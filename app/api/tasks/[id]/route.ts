import { isDashboardAuthorized, unauthorized } from "../../../../lib/auth";
import {
  deleteTask,
  getSetting,
  getTask,
  setTaskCompleted,
} from "../../../../lib/tasks";
import { sendTelegramMessage } from "../../../../lib/telegram";

type RouteContext = { params: Promise<{ id: string }> };

function parseTaskId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await isDashboardAuthorized(request))) return unauthorized();
  const id = parseTaskId((await context.params).id);
  if (!id) return Response.json({ error: "Некорректный номер" }, { status: 400 });
  const body = (await request.json()) as { completed?: boolean };
  if (typeof body.completed !== "boolean") {
    return Response.json({ error: "Не указан статус" }, { status: 400 });
  }
  const previousTask = await getTask(id);
  if (!previousTask) {
    return Response.json({ error: "Поручение не найдено" }, { status: 404 });
  }
  const task = await setTaskCompleted(id, body.completed);
  if (!task) return Response.json({ error: "Поручение не найдено" }, { status: 404 });

  let notificationSent: boolean | null = null;
  if (body.completed && !previousTask.completed && task.source === "telegram") {
    const chatId = task.sourceChatId ?? (await getSetting("telegram_chat_id"));
    notificationSent = false;
    if (chatId) {
      try {
        await sendTelegramMessage(chatId, `Задача готова ✓\n\n${task.title}`);
        notificationSent = true;
      } catch (error) {
        console.error("Failed to send task completion notification", error);
      }
    }
  }

  return Response.json({ task, notificationSent });
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!(await isDashboardAuthorized(request))) return unauthorized();
  const id = parseTaskId((await context.params).id);
  if (!id) return Response.json({ error: "Некорректный номер" }, { status: 400 });
  const deleted = await deleteTask(id);
  if (!deleted) return Response.json({ error: "Поручение не найдено" }, { status: 404 });
  return Response.json({ ok: true });
}
