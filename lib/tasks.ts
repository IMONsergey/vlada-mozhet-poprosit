import { getRuntime } from "./runtime";

type TaskRow = {
  id: number;
  title: string;
  completed: number;
  created_by_name: string;
  source: string;
  source_user_id: string | null;
  source_chat_id: string | null;
  created_at: string;
  completed_at: string | null;
};

export type Task = {
  id: number;
  title: string;
  completed: boolean;
  createdByName: string;
  source: string;
  sourceUserId: string | null;
  sourceChatId: string | null;
  createdAt: string;
  completedAt: string | null;
};

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed === 1,
    createdByName: row.created_by_name,
    source: row.source,
    sourceUserId: row.source_user_id,
    sourceChatId: row.source_chat_id,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

export async function listTasks(filter: "open" | "done" | "all" = "all") {
  const { DB } = getRuntime();
  const where =
    filter === "open"
      ? "WHERE completed = 0"
      : filter === "done"
        ? "WHERE completed = 1"
        : "";
  const result = await DB.prepare(
    `SELECT id, title, completed, created_by_name, source, source_user_id,
            source_chat_id,
            created_at, completed_at
       FROM tasks
       ${where}
      ORDER BY completed ASC, created_at DESC, id DESC
      LIMIT 300`,
  ).all<TaskRow>();
  return result.results.map(mapTask);
}

export async function getTaskCounts() {
  const { DB } = getRuntime();
  const result = await DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END) AS open,
       SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS done
     FROM tasks`,
  ).first<{ total: number; open: number | null; done: number | null }>();
  return {
    total: result?.total ?? 0,
    open: result?.open ?? 0,
    done: result?.done ?? 0,
  };
}

export async function createTask(input: {
  title: string;
  createdByName?: string;
  source?: "telegram" | "dashboard";
  sourceUserId?: string | null;
  sourceChatId?: string | null;
  sourceMessageId?: string | null;
}) {
  const { DB } = getRuntime();
  const title = input.title.trim().slice(0, 2000);
  if (!title) throw new Error("Task title is required");

  if (input.sourceChatId && input.sourceMessageId) {
    await DB.prepare(
      `INSERT OR IGNORE INTO tasks
        (title, created_by_name, source, source_user_id, source_chat_id, source_message_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        title,
        input.createdByName?.trim().slice(0, 120) || "Влада",
        input.source ?? "dashboard",
        input.sourceUserId ?? null,
        input.sourceChatId,
        input.sourceMessageId,
      )
      .run();

    const existing = await DB.prepare(
      `SELECT id, title, completed, created_by_name, source, source_user_id,
              source_chat_id,
              created_at, completed_at
         FROM tasks
        WHERE source_chat_id = ? AND source_message_id = ?`,
    )
      .bind(input.sourceChatId, input.sourceMessageId)
      .first<TaskRow>();
    if (!existing) throw new Error("Task could not be created");
    return mapTask(existing);
  }

  const row = await DB.prepare(
    `INSERT INTO tasks (title, created_by_name, source, source_user_id)
     VALUES (?, ?, ?, ?)
     RETURNING id, title, completed, created_by_name, source, source_user_id,
               source_chat_id,
               created_at, completed_at`,
  )
    .bind(
      title,
      input.createdByName?.trim().slice(0, 120) || "Сергей",
      input.source ?? "dashboard",
      input.sourceUserId ?? null,
    )
    .first<TaskRow>();
  if (!row) throw new Error("Task could not be created");
  return mapTask(row);
}

export async function setTaskCompleted(id: number, completed: boolean) {
  const { DB } = getRuntime();
  const row = await DB.prepare(
    `UPDATE tasks
        SET completed = ?, completed_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END
      WHERE id = ?
      RETURNING id, title, completed, created_by_name, source, source_user_id,
                source_chat_id,
                created_at, completed_at`,
  )
    .bind(completed ? 1 : 0, completed ? 1 : 0, id)
    .first<TaskRow>();
  return row ? mapTask(row) : null;
}

export async function getTask(id: number) {
  const { DB } = getRuntime();
  const row = await DB.prepare(
    `SELECT id, title, completed, created_by_name, source, source_user_id,
            source_chat_id, created_at, completed_at
       FROM tasks
      WHERE id = ?`,
  )
    .bind(id)
    .first<TaskRow>();
  return row ? mapTask(row) : null;
}

export async function deleteTask(id: number) {
  const { DB } = getRuntime();
  const result = await DB.prepare("DELETE FROM tasks WHERE id = ?")
    .bind(id)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function getSetting(key: string) {
  const { DB } = getRuntime();
  return DB.prepare("SELECT value FROM app_settings WHERE key = ?")
    .bind(key)
    .first<string>("value");
}

export async function setSetting(key: string, value: string) {
  const { DB } = getRuntime();
  await DB.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
  )
    .bind(key, value)
    .run();
}

export async function claimTelegramUser(input: {
  userId: string;
  chatId: string;
  name: string;
}) {
  const { DB } = getRuntime();
  await DB.batch([
    DB.prepare(
      "INSERT OR IGNORE INTO app_settings (key, value) VALUES ('telegram_user_id', ?)",
    ).bind(input.userId),
    DB.prepare(
      "INSERT OR IGNORE INTO app_settings (key, value) VALUES ('telegram_chat_id', ?)",
    ).bind(input.chatId),
    DB.prepare(
      "INSERT OR IGNORE INTO app_settings (key, value) VALUES ('telegram_user_name', ?)",
    ).bind(input.name.slice(0, 120)),
  ]);
  const ownerId = await getSetting("telegram_user_id");
  return ownerId === input.userId;
}

export async function getBotStatus() {
  const [telegramUserId, telegramUserName, webhookConfiguredAt] =
    await Promise.all([
      getSetting("telegram_user_id"),
      getSetting("telegram_user_name"),
      getSetting("webhook_configured_at"),
    ]);
  return {
    claimed: Boolean(telegramUserId),
    claimedByName: telegramUserName ?? null,
    webhookConfigured: Boolean(webhookConfiguredAt),
  };
}
