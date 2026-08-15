import { isBootstrapAuthorized } from "../../../../lib/auth";
import { setSetting } from "../../../../lib/tasks";
import { callTelegram } from "../../../../lib/telegram";
import { requireRuntimeSecret } from "../../../../lib/runtime";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(request: Request, context: RouteContext) {
  const token = (await context.params).token;
  if (!(await isBootstrapAuthorized(token))) {
    return new Response("Not found", { status: 404 });
  }
  const origin = new URL(request.url).origin;
  await callTelegram("setWebhook", {
    url: `${origin}/api/telegram/webhook`,
    secret_token: requireRuntimeSecret("TELEGRAM_WEBHOOK_SECRET"),
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
  await Promise.all([
    callTelegram("setMyCommands", {
      commands: [
        { command: "start", description: "Подключить бота" },
        { command: "list", description: "Показать открытые поручения" },
        { command: "done", description: "Отметить поручение выполненным" },
        { command: "help", description: "Показать подсказку" },
      ],
    }),
    callTelegram("setMyDescription", {
      description: "Поручения Влады сразу попадают в общий список.",
    }),
  ]);
  await setSetting("webhook_configured_at", new Date().toISOString());
  return new Response(
    "<!doctype html><meta charset=utf-8><title>Готово</title><style>body{font-family:Arial;display:grid;place-items:center;min-height:100vh;margin:0;background:#f6f3ef;color:#161516}main{text-align:center}b{font-size:64px;color:#2f7d5c}h1{font-size:32px}</style><main><b>✓</b><h1>Telegram-бот подключён</h1><p>Теперь можно закрыть эту страницу.</p></main>",
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );
}
