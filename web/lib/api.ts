export const API = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export function ownerId(): string {
  if (typeof window === "undefined") return "ssr-placeholder";
  let id = localStorage.getItem("sardi-owner");
  if (!id) {
    id = "o" + Array.from(crypto.getRandomValues(new Uint8Array(10))).map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("sardi-owner", id);
  }
  return id;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!API) throw new Error("NEXT_PUBLIC_API_URL is not configured");
  const r = await fetch(API + path, {
    method: opts.method ?? "GET",
    headers: { "content-type": "application/json", "x-owner-id": ownerId() },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await r.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* non-JSON */ }
  if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status})`);
  return data as T;
}

export function istTime(iso?: string | null): string {
  if (!iso) return "unknown";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short",
    hour: "2-digit", minute: "2-digit", hour12: true }) + " IST";
}

export const CONDITION_LABEL: Record<string, string> = { asthma: "Asthma", bp: "High BP", heart: "Heart", arthritis: "Arthritis", diabetes: "Diabetes" };
export const HEATING_LABEL: Record<string, string> = { coal: "Coal angithi/sigdi", gas: "Gas heater", electric: "Electric heater", none: "No heater" };

export const profileLine = (p: any) =>
  [p.conditions.length ? p.conditions.map((c: string) => CONDITION_LABEL[c]).join(", ") : "No listed conditions",
    HEATING_LABEL[p.heating], p.ventilated ? "Ventilated room" : "Closed room"].join(" · ");

export const fmtDuration = (s: number) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);
