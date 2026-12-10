import { track } from "../analytics.js";
import { MAX_FILE_BYTES, api, uploadFile, waitForFile } from "../api.js";
import { formatDue, formatSize, groupOf, todayISO } from "../dates.js";
import { ICONS, confirmButton, h, icon } from "../dom.js";
import { priorityMark, priorityPicker } from "../priority.js";
import * as store from "../store.js";
import { attempt, toast } from "../toast.js";

const GROUPS = [
  ["overdue", "Overdue"],
  ["today", "Today"],
  ["upcoming", "Upcoming"],
  ["someday", "No due date"],
  ["done", "Done"],
];
const RANK = { high: 0, medium: 1, low: 2 };

function sortTasks(a, b) {
  if (a.done && b.done) return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
  return (
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
    RANK[a.priority] - RANK[b.priority] ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

// Presigned image URLs live 5 minutes; reuse them for 4 so re-renders do not refetch.
const previewCache = new Map();
async function fileUrl(task, file, download = false) {
  const key = `${file.id}:${download}`;
  const hit = previewCache.get(key);
  if (hit && Date.now() - hit.at < 240_000) return hit.url;
  const { url } = await api(`/tasks/${task.id}/files/${file.id}${download ? "?download=1" : ""}`);
  previewCache.set(key, { url, at: Date.now() });
  return url;
}

export function mountTasks(container) {
  const summary = h("p", { class: "today-summary" });
  const list = h("div", { class: "task-groups" });

  const titleInput = h("input", {
    id: "new-task-title",
    name: "title",
    required: true,
    maxlength: "200",
    autocomplete: "off",
    placeholder: "What needs doing?",
  });
  const dueInput = h("input", { id: "new-task-due", name: "dueDate", type: "date", value: todayISO() });
  const form = h(
    "form",
    { class: "quick-add" },
    h("label", { for: "new-task-title" }, "New task"),
    titleInput,
    h("label", { for: "new-task-due" }, "Due date"),
    dueInput,
    priorityPicker("new-priority"),
    h("button", { type: "submit", class: "btn-primary" }, "Add task"),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    const created = await attempt(
      () =>
        store.addTask({
          title: titleInput.value,
          dueDate: dueInput.value || null,
          priority: form.elements["new-priority"].value,
        }),
      "Task added",
    );
    button.disabled = false;
    if (created) {
      titleInput.value = "";
      titleInput.focus();
    }
  });

  const now = new Date();
  const aside = h(
    "aside",
    { class: "today" },
    h("p", { class: "today-weekday" }, now.toLocaleDateString("en-GB", { weekday: "long" })),
    h("h1", { class: "today-date" }, now.toLocaleDateString("en-GB", { day: "numeric", month: "short" })),
    summary,
    form,
  );

  container.replaceChildren(h("div", { class: "tasks-layout" }, aside, h("section", { class: "task-list", "aria-label": "Tasks" }, list)));

  function update() {
    const today = todayISO();
    const groups = Object.fromEntries(GROUPS.map(([key]) => [key, []]));
    for (const task of store.state.tasks) groups[groupOf(task, today)].push(task);
    for (const key in groups) groups[key].sort(sortTasks);

    const parts = [];
    if (groups.today.length) parts.push(`${groups.today.length} due today`);
    if (groups.overdue.length) parts.push(`${groups.overdue.length} overdue`);
    summary.textContent = !store.state.loaded
      ? "Loading your tasks"
      : parts.length
        ? `${parts.join(", ")}.`
        : "Nothing due today.";
    summary.classList.toggle("has-overdue", groups.overdue.length > 0);

    if (store.state.loaded && store.state.tasks.length === 0) {
      list.replaceChildren(
        h("p", { class: "empty" }, "No tasks yet. Write one in the form and press Add task."),
      );
      return;
    }

    list.replaceChildren(
      ...GROUPS.filter(([key]) => groups[key].length).map(([key, label]) =>
        h(
          "section",
          { class: `group group-${key}` },
          h("h2", {}, label, h("span", { class: "count" }, String(groups[key].length))),
          h("ul", { role: "list" }, groups[key].map((t) => taskRow(t, today))),
        ),
      ),
    );
  }

  return { update };
}

function taskRow(task, today) {
  const expanded = store.state.expandedTaskId === task.id;
  const overdue = !task.done && task.dueDate && task.dueDate < today;

  const check = h(
    "button",
    {
      type: "button",
      class: "check",
      "aria-pressed": String(task.done),
      "aria-label": task.done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`,
      onclick: async () => {
        check.disabled = true;
        const done = !task.done;
        const updated = await attempt(() => store.updateTask(task.id, { done }), done ? "Task done" : "Task reopened");
        if (updated && done) {
          // GA4 custom event (see README, "Analytics").
          track("task_completed", {
            priority: task.priority,
            had_due_date: task.dueDate ? "yes" : "no",
            overdue: overdue ? "yes" : "no",
          });
        }
      },
    },
    icon(ICONS.check),
  );

  const toggle = h(
    "button",
    {
      type: "button",
      class: "task-title",
      "aria-expanded": String(expanded),
      onclick: () => {
        store.state.expandedTaskId = expanded ? null : task.id;
        store.emit();
      },
    },
    h("span", { class: "strike" }, task.title),
  );

  const meta = h(
    "span",
    { class: "task-meta" },
    task.dueDate ? h("time", { class: overdue ? "due overdue" : "due", datetime: task.dueDate }, formatDue(task.dueDate)) : null,
    priorityMark(task.priority),
    task.files?.length
      ? h("span", { class: "clip", title: `${task.files.length} attached` }, icon(ICONS.clip), String(task.files.length))
      : null,
  );

  return h(
    "li",
    { class: `task${task.done ? " done" : ""}${expanded ? " open" : ""}`, "data-id": task.id },
    h("div", { class: "task-line" }, check, toggle, meta),
    expanded ? taskDetails(task) : null,
  );
}

function taskDetails(task) {
  const id = (name) => `task-${task.id}-${name}`;
  const title = h("input", { id: id("title"), value: task.title, maxlength: "200", required: true });
  const due = h("input", { id: id("due"), type: "date", value: task.dueDate ?? "" });
  const edit = h(
    "form",
    { class: "task-edit" },
    h("div", { class: "field grow" }, h("label", { for: id("title") }, "Title"), title),
    h("div", { class: "field" }, h("label", { for: id("due") }, "Due date"), due),
    priorityPicker(id("priority"), task.priority),
    h("button", { type: "submit", class: "btn-secondary" }, "Save changes"),
  );
  edit.addEventListener("submit", (e) => {
    e.preventDefault();
    attempt(
      () =>
        store.updateTask(task.id, {
          title: title.value,
          dueDate: due.value || null,
          priority: edit.elements[id("priority")].value,
        }),
      "Changes saved",
    );
  });

  const status = h("p", { class: "upload-status", role: "status" });
  const fileInput = h("input", { type: "file", id: id("file"), class: "visually-hidden" });
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return toast("Files can be up to 10 MB.", "error");
    status.textContent = `Uploading ${file.name}`;
    const slot = await attempt(() => uploadFile(task.id, file));
    if (!slot) return (status.textContent = "");
    status.textContent = "Processing the file";
    const result = await attempt(() => waitForFile(task.id, slot.id));
    status.textContent = "";
    if (!result) return;
    store.setTaskFiles(task.id, result.files);
    toast(result.found ? "File attached" : "File uploaded. It will appear in a moment.");
  });

  const files = h(
    "div",
    { class: "files" },
    h("h3", {}, "Files"),
    task.files.length
      ? h("ul", { role: "list", class: "file-list" }, task.files.map((f) => fileRow(task, f)))
      : h("p", { class: "muted" }, "No files attached."),
    h("label", { for: id("file"), class: "btn-secondary file-pick" }, icon(ICONS.clip), "Attach file"),
    fileInput,
    h("p", { class: "muted small" }, "Up to 10 MB. Images show a preview."),
    status,
  );

  const remove = confirmButton("Delete task", "Click again to delete", () =>
    attempt(() => store.deleteTask(task.id), "Task deleted"),
  );

  return h("div", { class: "task-details" }, edit, files, h("div", { class: "task-actions" }, remove));
}

function fileRow(task, file) {
  const preview = file.isImage ? h("img", { class: "thumb", alt: `Preview of ${file.fileName}` }) : null;
  if (preview) {
    fileUrl(task, file)
      .then((url) => (preview.src = url))
      .catch(() => preview.remove());
  }
  const download = h(
    "button",
    {
      type: "button",
      class: "btn-quiet",
      onclick: async () => {
        const url = await attempt(() => fileUrl(task, file, true));
        if (url) h("a", { href: url, download: file.fileName }).click();
      },
    },
    "Download",
  );
  const remove = confirmButton("Remove", "Click again to remove", () =>
    attempt(() => store.deleteFile(task.id, file.id), "File removed"),
  );
  return h(
    "li",
    { class: "file" },
    preview,
    h("span", { class: "file-name" }, file.fileName),
    h("span", { class: "muted small" }, formatSize(file.size)),
    h("span", { class: "file-actions" }, download, remove),
  );
}

