"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Task = {
  id: number;
  title: string;
  completed: boolean;
  createdAt: string;
  completedAt: string | null;
  createdByName: string;
  source: string;
};

type DashboardData = {
  tasks: Task[];
  counts: { open: number; done: number; total: number };
  bot: {
    claimed: boolean;
    claimedByName: string | null;
    webhookConfigured: boolean;
  };
};

const STORAGE_KEY = "vlada_dashboard_password";

function formatTaskDate(value: string) {
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const isSameDay = (left: Date, right: Date) =>
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate();
  const day = isSameDay(date, today)
    ? "Сегодня"
    : isSameDay(date, yesterday)
      ? "Вчера"
      : new Intl.DateTimeFormat("ru-RU", {
          day: "numeric",
          month: "short",
        }).format(date);
  return `${day}, ${new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)}`;
}

export default function Dashboard() {
  const [password, setPassword] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [newTask, setNewTask] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTasks = useCallback(async (secret: string, silent = false) => {
    if (!secret) {
      setLoading(false);
      return false;
    }
    if (!silent) setLoading(true);
    try {
      const response = await fetch("/api/tasks", {
        headers: { "x-dashboard-password": secret },
        cache: "no-store",
      });
      if (response.status === 401) {
        sessionStorage.removeItem(STORAGE_KEY);
        setPassword("");
        setData(null);
        if (!silent) setLoginError("Пароль не подошёл");
        return false;
      }
      if (!response.ok) throw new Error("Не удалось загрузить поручения");
      setData((await response.json()) as DashboardData);
      setPassword(secret);
      sessionStorage.setItem(STORAGE_KEY, secret);
      setLoginError("");
      return true;
    } catch {
      if (!silent) setLoginError("Сервис временно недоступен. Попробуйте ещё раз.");
      return false;
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY) ?? "";
    const timer = window.setTimeout(() => void loadTasks(saved), 0);
    return () => window.clearTimeout(timer);
  }, [loadTasks]);

  useEffect(() => {
    if (!password) return;
    const timer = window.setInterval(() => void loadTasks(password, true), 8000);
    return () => window.clearInterval(timer);
  }, [loadTasks, password]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const visibleTasks = useMemo(() => {
    const tasks = data?.tasks ?? [];
    return tasks.filter((task) => {
      if (filter === "open") return !task.completed;
      if (filter === "done") return task.completed;
      return true;
    });
  }, [data, filter]);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (!passwordInput.trim()) return;
    await loadTasks(passwordInput.trim());
  }

  async function addTask(event: FormEvent) {
    event.preventDefault();
    const title = newTask.trim();
    if (!title || !password || saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-dashboard-password": password,
        },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) throw new Error();
      setNewTask("");
      setFilter("open");
      setNotice("Поручение добавлено");
      await loadTasks(password, true);
    } catch {
      setNotice("Не удалось добавить поручение");
    } finally {
      setSaving(false);
    }
  }

  async function toggleTask(task: Task) {
    if (!password || !data) return;
    const nextCompleted = !task.completed;
    setData({
      ...data,
      tasks: data.tasks.map((item) =>
        item.id === task.id ? { ...item, completed: nextCompleted } : item,
      ),
      counts: {
        ...data.counts,
        open: data.counts.open + (nextCompleted ? -1 : 1),
        done: data.counts.done + (nextCompleted ? 1 : -1),
      },
    });
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-dashboard-password": password,
        },
        body: JSON.stringify({ completed: nextCompleted }),
      });
      if (!response.ok) throw new Error();
      const result = (await response.json()) as { notificationSent?: boolean | null };
      setNotice(
        nextCompleted && result.notificationSent === true
          ? "Готово — Влада получила уведомление"
          : nextCompleted && result.notificationSent === false
            ? "Готово, но уведомление в Telegram не отправилось"
            : nextCompleted
              ? "Отмечено выполненным"
              : "Возвращено в работу",
      );
    } catch {
      setNotice("Изменение не сохранилось");
      await loadTasks(password, true);
    }
  }

  async function removeTask(task: Task) {
    if (!password || !window.confirm(`Удалить поручение «${task.title}»?`)) return;
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "DELETE",
        headers: { "x-dashboard-password": password },
      });
      if (!response.ok) throw new Error();
      setNotice("Поручение удалено");
      await loadTasks(password, true);
    } catch {
      setNotice("Не удалось удалить поручение");
    }
  }

  function logout() {
    sessionStorage.removeItem(STORAGE_KEY);
    setPassword("");
    setPasswordInput("");
    setData(null);
  }

  if (loading && !data) {
    return (
      <main className="login-shell">
        <div className="loader" aria-label="Загрузка" />
      </main>
    );
  }

  if (!password || !data) {
    return (
      <main className="login-shell">
        <div className="login-orb" />
        <section className="login-card">
          <span className="brand-mark">В</span>
          <p className="eyebrow">Личный список</p>
          <h1 className="login-title">Влада может попросить</h1>
          <p className="login-copy">
            Введите пароль, чтобы открыть поручения. Он нужен только один раз за
            текущий сеанс.
          </p>
          <form className="login-form" onSubmit={login}>
            <label htmlFor="dashboard-password">Пароль</label>
            <input
              autoComplete="current-password"
              autoFocus
              id="dashboard-password"
              onChange={(event) => setPasswordInput(event.target.value)}
              placeholder="Введите пароль"
              type="password"
              value={passwordInput}
            />
            <button disabled={loading} type="submit">
              {loading ? "Проверяю…" : "Открыть список"}
            </button>
          </form>
          {loginError ? <p className="form-error">{loginError}</p> : null}
        </section>
      </main>
    );
  }

  const botLabel = !data.bot.webhookConfigured
    ? "Telegram настраивается"
    : data.bot.claimed
      ? `Подключена: ${data.bot.claimedByName ?? "Влада"}`
      : "Ждём /start от Влады";

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      {notice ? <div className="toast">{notice}</div> : null}

      <section className="dashboard">
        <header className="topbar">
          <a className="brand" href="#top" aria-label="На главную">
            <span className="brand-mark">В</span>
            <span>Влада может попросить</span>
          </a>
          <div className="topbar-actions">
            <div className="connection-pill">
              <span
                className={
                  data.bot.webhookConfigured ? "connection-dot" : "connection-dot waiting"
                }
              />
              {botLabel}
            </div>
            <button className="logout-button" onClick={logout} type="button">
              Выйти
            </button>
          </div>
        </header>

        <div className="hero" id="top">
          <div>
            <p className="eyebrow">Список поручений</p>
            <h1>
              Что нужно
              <br />
              <span>не забыть.</span>
            </h1>
          </div>
          <div className="hero-side">
            <p className="hero-note">
              Влада пишет боту — поручение сразу появляется здесь. Выполненное
              можно отметить одним нажатием.
            </p>
            <form className="quick-add" onSubmit={addTask}>
              <label className="sr-only" htmlFor="new-task">
                Новое поручение
              </label>
              <input
                id="new-task"
                maxLength={2000}
                onChange={(event) => setNewTask(event.target.value)}
                placeholder="Добавить вручную"
                value={newTask}
              />
              <button disabled={!newTask.trim() || saving} type="submit">
                <span aria-hidden="true">+</span>
                <span className="sr-only">Добавить</span>
              </button>
            </form>
          </div>
        </div>

        <div className="summary-row">
          <div className="summary-main">
            <span className="summary-number">{data.counts.open}</span>
            <span className="summary-label">сейчас в работе</span>
          </div>
          <div className="summary-secondary">
            <span>{data.counts.done}</span>
            <span>выполнено</span>
          </div>
        </div>

        <nav className="filters" aria-label="Фильтр поручений">
          {[
            ["open", "В работе"],
            ["done", "Готово"],
            ["all", "Все"],
          ].map(([value, label]) => (
            <button
              className={filter === value ? "filter active" : "filter"}
              key={value}
              onClick={() => setFilter(value as typeof filter)}
              type="button"
            >
              {label}
            </button>
          ))}
        </nav>

        <section className="task-list" aria-live="polite">
          {visibleTasks.length ? (
            visibleTasks.map((task) => (
              <article
                className={task.completed ? "task-card completed" : "task-card"}
                key={task.id}
              >
                <button
                  aria-label={
                    task.completed
                      ? `Вернуть поручение «${task.title}» в работу`
                      : `Отметить поручение «${task.title}» выполненным`
                  }
                  className="task-check"
                  onClick={() => toggleTask(task)}
                  type="button"
                >
                  <span />
                </button>
                <div className="task-content">
                  <h2>{task.title}</h2>
                  <p>
                    {task.createdByName} · {formatTaskDate(task.createdAt)}
                  </p>
                </div>
                <div className="task-actions">
                  <span className="task-index">
                    {String(task.id).padStart(2, "0")}
                  </span>
                  <button
                    aria-label={`Удалить поручение «${task.title}»`}
                    className="delete-button"
                    onClick={() => removeTask(task)}
                    type="button"
                  >
                    Удалить
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <span>✓</span>
              <h2>Здесь пока пусто</h2>
              <p>
                {filter === "open"
                  ? "Все поручения выполнены — редкий и прекрасный момент."
                  : "Поручения появятся здесь после сообщения боту."}
              </p>
            </div>
          )}
        </section>

        <footer>
          <span>Обновляется автоматически</span>
          <span>Сделано для Влады и Сергея</span>
        </footer>
      </section>
    </main>
  );
}
