#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { SardiStack } from "../lib/sardi-stack";

const app = new cdk.App();
new SardiStack(app, "SardiSaathi", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? "ap-south-1" },
});
