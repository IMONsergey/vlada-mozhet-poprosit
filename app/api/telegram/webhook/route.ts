import { isTelegramWebhookAuthorized } from "../../../../lib/auth";
import {
  claimTelegramUser,
  createTask,
  getSetting,
} from "../../../../lib/tasks";
import { sendTelegramMessage } from "../../../../lib/telegram";

type TelegramUser = {
  id: number;
  first_name?: string;
  last_name?: string;
};

type TelegramMessage = {
  message_id: number;
  text?: string;
  chat: { id: number; type: string };
  from?: TelegramUser;
};

type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
};

function personName(user: TelegramUser) {
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || "Влада";
}

async function isOwner(userId: string) {
  return (await getSetting("telegram_user_id")) === userId;
}

async function handleStart(message: TelegramMessage) {
  if (!message.from || message.chat.type !== "private") return;
  const userId = String(message.from.id);
  const chatId = String(message.chat.id);
  const name = personName(message.from);
  const claimed = await claimTelegramUser({ userId, chatId, name });
  if (!claimed) {
    await sendTelegramMessage(
      chatId,
      "Этот бот уже привязан к другому человеку.",
    );
    return;
  }
  await sendTelegramMessage(
    chatId,
    "Бот подключён ✓\n\nТеперь просто напишите поручение обычным сообщением.",
  );
}

async function handleTaskMessage(message: TelegramMessage, text: string) {
  if (!message.from) return;
  const userId = String(message.from.id);
  const chatId = String(message.chat.id);
  if (!(await isOwner(userId))) {
    await sendTelegramMessage(chatId, "Сначала отправьте /start, чтобы привязать бота.");
    return;
  }
  await createTask({
    title: text,
    createdByName: personName(message.from),
    source: "telegram",
    sourceUserId: userId,
    sourceChatId: chatId,
    sourceMessageId: String(message.message_id),
  });
  await sendTelegramMessage(chatId, "Задача отправлена ✓");
}

async function handleMessage(message: TelegramMessage) {
  const text = message.text?.trim();
  if (!text || !message.from || message.chat.type !== "private") return;
  if (text.startsWith("/start")) return handleStart(message);
  if (text.startsWith("/")) {
    return sendTelegramMessage(
      String(message.chat.id),
      "Просто напишите поручение обычным сообщением.",
    );
  }
  return handleTaskMessage(message, text);
}

export async function POST(request: Request) {
  if (!(await isTelegramWebhookAuthorized(request))) {
    return new Response("Forbidden", { status: 403 });
  }
  const update = (await request.json()) as TelegramUpdate;
  if (update.message) await handleMessage(update.message);
  return Response.json({ ok: true });
}
