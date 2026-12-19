import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import * as path from "path";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as secrets from "aws-cdk-lib/aws-secretsmanager";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import * as integ from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as sfn from "aws-cdk-lib/aws-stepfunctions";
import * as tasks from "aws-cdk-lib/aws-stepfunctions-tasks";
import * as logs from "aws-cdk-lib/aws-logs";
import * as amplify from "aws-cdk-lib/aws-amplify";

export class SardiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, props);
    const ctx = (k: string, d: string) => (this.node.tryGetContext(k) as string | undefined) ?? d;
    const CFG = "/sardi";

    // ---- Data ---------------------------------------------------------------------------------
    const table = new dynamodb.Table(this, "Table", {
      tableName: "SardiSaathi",
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const ackSecret = new secrets.Secret(this, "AckSigningKey", {
      description: "HMAC key for one-tap acknowledge links",
      generateSecretString: { passwordLength: 48, excludePunctuation: true },
    });

    // ---- Frontend hosting (Amplify; manual or GitHub-connected deploys) -----------------------
    const amp = new amplify.CfnApp(this, "WebApp", {
      name: "sardi-saathi",
      platform: "WEB",
      customRules: [
        { source: "/<*>", target: "/index.html", status: "404-200" },
      ],
    });
    const ampBranch = new amplify.CfnBranch(this, "WebBranch", { appId: amp.attrAppId, branchName: "main", stage: "PRODUCTION" });
    const webUrl = `https://main.${amp.attrDefaultDomain}`;

    // ---- Runtime config in SSM (editable without redeploy) ------------------------------------
    const params: Record<string, string> = {
      SENDER_EMAIL: ctx("senderEmail", "CHANGE_ME@example.com"),
      DEMO_PRIMARY_EMAIL: ctx("demoPrimaryEmail", ctx("senderEmail", "CHANGE_ME@example.com")),
      DEMO_BACKUP_EMAIL: ctx("demoBackupEmail", ctx("senderEmail", "CHANGE_ME@example.com")),
      BEDROCK_MODEL_ID: ctx("bedrockModelId", "apac.amazon.nova-lite-v1:0"),
      BEDROCK_REGION: ctx("bedrockRegion", "ap-south-1"),
      SES_REGION: ctx("sesRegion", this.region),
      ACK_MINUTES: "15",
      DEMO_ACK_MINUTES: "1",
      WEB_URL: webUrl,
    };
    for (const [k, v] of Object.entries(params)) {
      new ssm.StringParameter(this, `P${k}`, { parameterName: `${CFG}/${k}`, stringValue: v });
    }
    const readConfig = new iam.PolicyStatement({
      actions: ["ssm:GetParametersByPath"],
      resources: [`arn:${this.partition}:ssm:${this.region}:${this.account}:parameter${CFG}`],
    });

    // ---- Lambdas ------------------------------------------------------------------------------
    const layer = new lambda.LayerVersion(this, "DepsLayer", {
      code: lambda.Code.fromAsset(path.join(__dirname, "../../backend/build/layer")),
      compatibleRuntimes: [lambda.Runtime.PYTHON_3_12],
      compatibleArchitectures: [lambda.Architecture.ARM_64],
      description: "strands-agents, boto3 deps",
    });
    const code = lambda.Code.fromAsset(path.join(__dirname, "../../backend"), {
      exclude: [".venv", "build", "tests", "__pycache__", "**/__pycache__", ".pytest_cache", "*.md"],
    });
    const common = {
      runtime: lambda.Runtime.PYTHON_3_12, architecture: lambda.Architecture.ARM_64, code, layers: [layer],
      logRetention: logs.RetentionDays.ONE_WEEK,
      environment: { TABLE_NAME: table.tableName, CONFIG_PREFIX: CFG, ACK_SECRET_ARN: ackSecret.secretArn,
        POWERTOOLS_LOG_LEVEL: "INFO" },
    };

    const checker = new lambda.Function(this, "Checker", {
      ...common, handler: "handlers.checker.handler", timeout: cdk.Duration.seconds(90), memorySize: 1024,
      description: "Fetch weather, score risk, run Strands agent, send alerts",
    });
    const escalator = new lambda.Function(this, "Escalator", {
      ...common, handler: "handlers.escalator.handler", timeout: cdk.Duration.seconds(30), memorySize: 256,
      description: "Escalation steps (reminder, backup contact)",
    });
    const api = new lambda.Function(this, "Api", {
      ...common, handler: "handlers.api.handler", timeout: cdk.Duration.seconds(20), memorySize: 512,
      description: "HTTP API for the web app",
      environment: { ...common.environment, CHECKER_FN: checker.functionName },
    });

    // least-privilege: each role gets only what that function does
    table.grantReadWriteData(checker);
    table.grantReadWriteData(escalator);
    table.grantReadWriteData(api);
    for (const f of [checker, escalator, api]) {
      ackSecret.grantRead(f);
      f.addToRolePolicy(readConfig);
    }
    checker.grantInvoke(api);
    const sesSend = new iam.PolicyStatement({
      actions: ["ses:SendEmail"],
      resources: [`arn:${this.partition}:ses:*:${this.account}:identity/*`],
    });
    checker.addToRolePolicy(sesSend);
    escalator.addToRolePolicy(sesSend);
    checker.addToRolePolicy(new iam.PolicyStatement({
      actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      resources: [`arn:${this.partition}:bedrock:*::foundation-model/*`,
                  `arn:${this.partition}:bedrock:*:${this.account}:inference-profile/*`],
    }));

    // ---- Escalation state machine: wait -> remind primary -> wait -> alert backup -----------
    const remind = new tasks.LambdaInvoke(this, "RemindPrimary", {
      lambdaFunction: escalator, payload: sfn.TaskInput.fromObject({ action: "remind", "alertId.$": "$.alertId" }),
      resultPath: "$.remind", payloadResponseOnly: true,
    });
    const backup = new tasks.LambdaInvoke(this, "AlertBackup", {
      lambdaFunction: escalator, payload: sfn.TaskInput.fromObject({ action: "backup", "alertId.$": "$.alertId" }),
      resultPath: "$.backup", payloadResponseOnly: true,
    });
    const wait1 = new sfn.Wait(this, "WaitForAck", { time: sfn.WaitTime.secondsPath("$.waitSeconds") });
    const wait2 = new sfn.Wait(this, "WaitAgain", { time: sfn.WaitTime.secondsPath("$.waitSeconds") });
    const done = new sfn.Succeed(this, "Done");
    const definition = wait1.next(remind).next(
      new sfn.Choice(this, "AckedAfterReminder?")
        .when(sfn.Condition.booleanEquals("$.remind.acked", true), done)
        .otherwise(wait2.next(backup).next(done)));
    const sm = new sfn.StateMachine(this, "Escalation", {
      stateMachineName: "SardiSaathiEscalation",
      definitionBody: sfn.DefinitionBody.fromChainable(definition), timeout: cdk.Duration.hours(2),
      logs: { destination: new logs.LogGroup(this, "SfnLogs", { retention: logs.RetentionDays.ONE_WEEK }),
              level: sfn.LogLevel.ERROR },
    });
    sm.grantStartExecution(checker);
    checker.addEnvironment("ESCALATION_SM_ARN", sm.stateMachineArn);

    // ---- HTTP API -----------------------------------------------------------------------------
    const http = new apigw.HttpApi(this, "HttpApi", {
      apiName: "sardi-saathi",
      corsPreflight: { allowOrigins: ["*"], allowMethods: [apigw.CorsHttpMethod.ANY], allowHeaders: ["content-type", "x-owner-id"] },
    });
    http.addRoutes({ path: "/{proxy+}", methods: [apigw.HttpMethod.ANY], integration: new integ.HttpLambdaIntegration("ApiInt", api) });
    const stage = http.defaultStage?.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingBurstLimit: 30, throttlingRateLimit: 15 };
    const apiUrl = http.apiEndpoint;
    new ssm.StringParameter(this, "PAPI_URL", { parameterName: `${CFG}/API_URL`, stringValue: apiUrl });

    // ---- Recurring check: EventBridge Scheduler every 3h --------------------------------------
    const schedRole = new iam.Role(this, "SchedulerRole", { assumedBy: new iam.ServicePrincipal("scheduler.amazonaws.com") });
    checker.grantInvoke(schedRole);
    new scheduler.CfnSchedule(this, "ThreeHourly", {
      name: "sardi-saathi-3h-check", scheduleExpression: "rate(3 hours)", flexibleTimeWindow: { mode: "OFF" },
      state: ctx("scheduleState", "ENABLED"),
      target: { arn: checker.functionArn, roleArn: schedRole.roleArn, input: JSON.stringify({ mode: "scheduled" }),
                retryPolicy: { maximumRetryAttempts: 1 } },
    });

    // ---- Outputs ------------------------------------------------------------------------------
    new cdk.CfnOutput(this, "ApiUrl", { value: apiUrl });
    new cdk.CfnOutput(this, "WebUrl", { value: webUrl });
    new cdk.CfnOutput(this, "AmplifyAppId", { value: amp.attrAppId });
    new cdk.CfnOutput(this, "StateMachineArn", { value: sm.stateMachineArn });
    void ampBranch;
  }
}
