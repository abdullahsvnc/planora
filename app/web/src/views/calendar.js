import { Calendar } from "@fullcalendar/core";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import { formatDue } from "../dates.js";
import { h } from "../dom.js";
import { priorityPicker } from "../priority.js";
import * as store from "../store.js";
import { attempt } from "../toast.js";

const toEvents = () =>
  store.state.tasks
    .filter((t) => t.dueDate)
    .map((t) => ({
      id: t.id,
      title: t.title,
      start: t.dueDate,
      allDay: true,
      classNames: [`ev-${t.priority}`, t.done ? "ev-done" : ""],
    }));

/** onOpenTask(id) switches to the Tasks view with that task open. */
export function mountCalendar(container, { onOpenTask }) {
  const host = h("div", { class: "calendar" });
  const dialog = addDialog();
  container.replaceChildren(
    h(
      "div",
      { class: "calendar-layout" },
      h("p", { class: "calendar-hint" }, "Click a day to add a task due that day. Click a task to open it."),
      host,
    ),
    dialog.el,
  );

  const calendar = new Calendar(host, {
    plugins: [dayGridPlugin, interactionPlugin],
    initialView: "dayGridMonth",
    firstDay: 1,
    height: "auto",
    dayMaxEvents: 3,
    headerToolbar: { left: "title", center: "", right: "today prev,next" },
    buttonText: { today: "This month" },
    events: toEvents(),
    dateClick: (info) => dialog.open(info.dateStr),
    eventClick: (info) => onOpenTask(info.event.id),
  });
  calendar.render();

  return {
    update() {
      calendar.getEventSources().forEach((s) => s.remove());
      calendar.addEventSource(toEvents());
    },
    destroy: () => calendar.destroy(),
  };
}

function addDialog() {
  const heading = h("h2", { id: "add-dialog-title" });
  const title = h("input", { id: "add-dialog-task", maxlength: "200", required: true, autocomplete: "off" });
  let date = null;
  const form = h(
    "form",
    { class: "dialog-form" },
    heading,
    h("label", { for: "add-dialog-task" }, "Task"),
    title,
    priorityPicker("dialog-priority"),
    h(
      "div",
      { class: "dialog-actions" },
      h("button", { type: "button", class: "btn-quiet", onclick: () => el.close() }, "Cancel"),
      h("button", { type: "submit", class: "btn-primary" }, "Add task"),
    ),
  );
  const el = h("dialog", { class: "add-dialog", "aria-labelledby": "add-dialog-title" }, form);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const created = await attempt(
      () => store.addTask({ title: title.value, dueDate: date, priority: form.elements["dialog-priority"].value }),
      "Task added",
    );
    if (created) el.close();
  });
  return {
    el,
    open(iso) {
      date = iso;
      heading.textContent = `New task for ${formatDue(iso)}`;
      title.value = "";
      el.showModal();
      title.focus();
    },
  };
}
