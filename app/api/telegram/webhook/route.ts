import { isTelegramWebhookAuthorized } from "../../../../lib/auth";
import {
  claimTelegramUser,
  createTask,
  getSetting,
  listTasks,
  setTaskCompleted,
} from "../../../../lib/tasks";
import { callTelegram, sendTelegramMessage } from "../../../../lib/telegram";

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

type CallbackQuery = {
  id: string;
  data?: string;
  from: TelegramUser;
  message?: TelegramMessage;
};

type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: CallbackQuery;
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
    "Готово, бот привязан к вам ✓\n\nПросто напишите поручение одним сообщением — оно сразу появится в общем списке.\n\nКоманды:\n/list — показать дела\n/done 12 — выполнить дело №12\n/help — подсказка",
  );
}

async function handleList(message: TelegramMessage) {
  if (!message.from) return;
  const chatId = String(message.chat.id);
  if (!(await isOwner(String(message.from.id)))) return;
  const tasks = (await listTasks("open")).slice(0, 12);
  if (!tasks.length) {
    await sendTelegramMessage(chatId, "Сейчас открытых поручений нет ✓");
    return;
  }
  const lines = tasks.map((task) => `№${task.id} — ${task.title}`);
  await sendTelegramMessage(chatId, `Сейчас в работе:\n\n${lines.join("\n")}`);
}

async function handleDoneCommand(message: TelegramMessage, text: string) {
  if (!message.from) return;
  const chatId = String(message.chat.id);
  if (!(await isOwner(String(message.from.id)))) return;
  const id = Number(text.split(/\s+/)[1]);
  if (!Number.isSafeInteger(id) || id < 1) {
    await sendTelegramMessage(chatId, "Напишите номер после команды, например: /done 12");
    return;
  }
  const task = await setTaskCompleted(id, true);
  await sendTelegramMessage(
    chatId,
    task ? `Готово ✓\n\n№${task.id} — ${task.title}` : "Поручение с таким номером не найдено.",
  );
}

async function handleTaskMessage(message: TelegramMessage, text: string, origin: string) {
  if (!message.from) return;
  const userId = String(message.from.id);
  const chatId = String(message.chat.id);
  if (!(await isOwner(userId))) {
    await sendTelegramMessage(chatId, "Сначала отправьте /start, чтобы привязать бота.");
    return;
  }
  const task = await createTask({
    title: text,
    createdByName: personName(message.from),
    source: "telegram",
    sourceUserId: userId,
    sourceChatId: chatId,
    sourceMessageId: String(message.message_id),
  });
  await sendTelegramMessage(chatId, `Поручение записано ✓\n\n№${task.id} — ${task.title}`, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: "Готово", callback_data: `done:${task.id}` },
          { text: "Открыть список", url: origin },
        ],
      ],
    },
  });
}

async function handleMessage(message: TelegramMessage, origin: string) {
  const text = message.text?.trim();
  if (!text || !message.from || message.chat.type !== "private") return;
  if (text.startsWith("/start")) return handleStart(message);
  if (text === "/help") {
    return sendTelegramMessage(
      String(message.chat.id),
      "Напишите любое поручение обычным сообщением.\n\n/list — открытые дела\n/done 12 — отметить дело №12 выполненным",
    );
  }
  if (text === "/list") return handleList(message);
  if (text.startsWith("/done")) return handleDoneCommand(message, text);
  if (text.startsWith("/")) {
    return sendTelegramMessage(String(message.chat.id), "Не знаю такую команду. Попробуйте /help");
  }
  return handleTaskMessage(message, text, origin);
}

async function handleCallback(query: CallbackQuery) {
  const match = query.data?.match(/^done:(\d+)$/);
  if (!match || !(await isOwner(String(query.from.id)))) {
    await callTelegram("answerCallbackQuery", {
      callback_query_id: query.id,
      text: "Недостаточно доступа",
      show_alert: true,
    });
    return;
  }
  const task = await setTaskCompleted(Number(match[1]), true);
  await callTelegram("answerCallbackQuery", {
    callback_query_id: query.id,
    text: task ? "Отмечено выполненным ✓" : "Поручение не найдено",
  });
  if (query.message) {
    await callTelegram("editMessageReplyMarkup", {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
      reply_markup: { inline_keyboard: [] },
    });
  }
}

export async function POST(request: Request) {
  if (!(await isTelegramWebhookAuthorized(request))) {
    return new Response("Forbidden", { status: 403 });
  }
  const update = (await request.json()) as TelegramUpdate;
  const origin = new URL(request.url).origin;
  if (update.message) await handleMessage(update.message, origin);
  if (update.callback_query) await handleCallback(update.callback_query);
  return Response.json({ ok: true });
}
