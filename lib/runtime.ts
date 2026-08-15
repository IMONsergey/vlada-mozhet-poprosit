export type RuntimeBindings = {
  DB: D1Database;
  ASSETS?: Fetcher;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  DASHBOARD_PASSWORD?: string;
  BOOTSTRAP_TOKEN?: string;
};

export function getRuntime(): RuntimeBindings {
  const runtime = (
    globalThis as typeof globalThis & { __VLADA_RUNTIME_ENV__?: RuntimeBindings }
  ).__VLADA_RUNTIME_ENV__;
  if (!runtime) {
    throw new Error("Cloudflare runtime bindings are unavailable");
  }
  return runtime;
}

export function requireRuntimeSecret(
  key:
    | "TELEGRAM_BOT_TOKEN"
    | "TELEGRAM_WEBHOOK_SECRET"
    | "DASHBOARD_PASSWORD"
    | "BOOTSTRAP_TOKEN",
) {
  const value = getRuntime()[key]?.trim();
  if (!value) {
    throw new Error(`Missing runtime secret: ${key}`);
  }
  return value;
}
