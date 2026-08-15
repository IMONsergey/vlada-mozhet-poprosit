import { isDashboardAuthorized, unauthorized } from "../../../lib/auth";
import { createTask, getBotStatus, getTaskCounts, listTasks } from "../../../lib/tasks";

export async function GET(request: Request) {
  if (!(await isDashboardAuthorized(request))) return unauthorized();
  const [tasks, counts, bot] = await Promise.all([
    listTasks("all"),
    getTaskCounts(),
    getBotStatus(),
  ]);
  return Response.json({ tasks, counts, bot });
}

export async function POST(request: Request) {
  if (!(await isDashboardAuthorized(request))) return unauthorized();
  const body = (await request.json()) as { title?: string };
  const title = body.title?.trim() ?? "";
  if (!title || title.length > 2000) {
    return Response.json(
      { error: "Введите поручение длиной до 2000 символов" },
      { status: 400 },
    );
  }
  const task = await createTask({
    title,
    createdByName: "Сергей",
    source: "dashboard",
  });
  return Response.json({ task }, { status: 201 });
}
