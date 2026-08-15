import { isDashboardAuthorized, unauthorized } from "../../../../lib/auth";
import { deleteTask, setTaskCompleted } from "../../../../lib/tasks";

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
  const task = await setTaskCompleted(id, body.completed);
  if (!task) return Response.json({ error: "Поручение не найдено" }, { status: 404 });
  return Response.json({ task });
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!(await isDashboardAuthorized(request))) return unauthorized();
  const id = parseTaskId((await context.params).id);
  if (!id) return Response.json({ error: "Некорректный номер" }, { status: 400 });
  const deleted = await deleteTask(id);
  if (!deleted) return Response.json({ error: "Поручение не найдено" }, { status: 404 });
  return Response.json({ ok: true });
}
