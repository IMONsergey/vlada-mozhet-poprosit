import { requireRuntimeSecret } from "./runtime";

const encoder = new TextEncoder();

async function safeEqual(left: string, right: string) {
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  const a = new Uint8Array(leftHash);
  const b = new Uint8Array(rightHash);
  let mismatch = 0;
  for (let index = 0; index < a.length; index += 1) {
    mismatch |= a[index] ^ b[index];
  }
  return mismatch === 0;
}

export async function isDashboardAuthorized(request: Request) {
  const provided = request.headers.get("x-dashboard-password") ?? "";
  return safeEqual(provided, requireRuntimeSecret("DASHBOARD_PASSWORD"));
}

export async function isTelegramWebhookAuthorized(request: Request) {
  const provided =
    request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  return safeEqual(provided, requireRuntimeSecret("TELEGRAM_WEBHOOK_SECRET"));
}

export async function isBootstrapAuthorized(token: string) {
  return safeEqual(token, requireRuntimeSecret("BOOTSTRAP_TOKEN"));
}

export function unauthorized() {
  return Response.json({ error: "Неверный пароль" }, { status: 401 });
}
