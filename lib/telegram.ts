import { requireRuntimeSecret } from "./runtime";

type TelegramResult<T> = {
  ok: boolean;
  result?: T;
  description?: string;
};

export async function callTelegram<T = unknown>(
  method: string,
  payload: Record<string, unknown>,
) {
  const token = requireRuntimeSecret("TELEGRAM_BOT_TOKEN");
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as TelegramResult<T>;
  if (!response.ok || !data.ok) {
    throw new Error(`Telegram API request failed: ${data.description ?? method}`);
  }
  return data.result as T;
}

export function sendTelegramMessage(
  chatId: string,
  text: string,
  options: Record<string, unknown> = {},
) {
  return callTelegram("sendMessage", {
    chat_id: chatId,
    text,
    link_preview_options: { is_disabled: true },
    ...options,
  });
}
