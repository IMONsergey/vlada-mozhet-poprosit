import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const tasks = sqliteTable(
  "tasks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    completed: integer("completed", { mode: "boolean" }).notNull().default(false),
    createdByName: text("created_by_name").notNull().default("Влада"),
    source: text("source").notNull().default("dashboard"),
    sourceUserId: text("source_user_id"),
    sourceChatId: text("source_chat_id"),
    sourceMessageId: text("source_message_id"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    completedAt: text("completed_at"),
  },
  (table) => [
    index("tasks_completed_created_idx").on(table.completed, table.createdAt),
    uniqueIndex("tasks_source_message_idx").on(
      table.sourceChatId,
      table.sourceMessageId,
    ),
  ],
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
