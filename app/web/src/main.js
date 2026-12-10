import "./style.css";
import { initAnalytics } from "./analytics.js";
import { initAuth, signIn, signOut } from "./auth.js";
import { h } from "./dom.js";
import * as store from "./store.js";
import { toast } from "./toast.js";
import { mountNotes } from "./views/notes.js";
import { mountTasks } from "./views/tasks.js";

const app = document.getElementById("app");
const VIEWS = [
  ["tasks", "Tasks"],
  ["calendar", "Calendar"],
  ["notes", "Notes"],
];

function welcome() {
  const now = new Date();
  app.replaceChildren(
    h(
      "main",
      { class: "welcome" },
      h("p", { class: "welcome-date" }, now.toLocaleDateString("en-GB", { weekday: "long" })),
      h("p", { class: "welcome-day" }, now.toLocaleDateString("en-GB", { day: "numeric", month: "long" })),
      h("h1", { class: "wordmark" }, "Planora"),
      h(
        "p",
        { class: "welcome-text" },
        "Your tasks, a month calendar and your notes in one place. Attach files to tasks and see what is due today.",
      ),
      h("button", { type: "button", class: "btn-primary btn-large", onclick: () => signIn() }, "Sign in with Microsoft"),
      h("p", { class: "muted small" }, "Use a personal Microsoft account or a work or school account."),
    ),
  );
}

function shell(account) {
  let current = null;
  let currentName = sessionStorage.getItem("planora:view") || "tasks";
  const main = h("main", { class: "view", id: "view", tabindex: "-1" });

  const tabs = VIEWS.map(([name, label]) =>
    h("button", { type: "button", class: "tab", "data-view": name, onclick: () => show(name) }, label),
  );

  app.replaceChildren(
    h(
      "header",
      { class: "bar" },
      h("span", { class: "wordmark small" }, "Planora"),
      h("nav", { class: "tabs", "aria-label": "Sections" }, tabs),
      h(
        "div",
        { class: "account" },
        h("span", { class: "account-name", title: account.username }, account.name || account.username),
        h("button", { type: "button", class: "btn-quiet", onclick: () => signOut() }, "Sign out"),
      ),
    ),
    main,
  );

  let showCount = 0;
  async function show(name) {
    const mine = ++showCount;
    current?.destroy?.();
    current = null;
    currentName = name;
    sessionStorage.setItem("planora:view", name);
    for (const tab of tabs) tab.setAttribute("aria-current", tab.dataset.view === name ? "page" : "false");
    if (name === "calendar") {
      // The calendar library is large, so it loads only when this tab opens.
      const { mountCalendar } = await import("./views/calendar.js");
      if (mine !== showCount) return; // another tab was chosen meanwhile
      current = mountCalendar(main, {
        onOpenTask: (id) => {
          store.state.expandedTaskId = id;
          show("tasks");
        },
      });
    } else if (name === "notes") {
      current = mountNotes(main);
    } else {
      current = mountTasks(main);
    }
    current.update();
  }

  store.subscribe(() => current?.update());
  show(VIEWS.some(([v]) => v === currentName) ? currentName : "tasks");
  store.loadAll().catch((err) => {
    console.error(err);
    toast(`Could not load your data. ${err.message}`, "error");
  });
}

async function start() {
  initAnalytics();
  try {
    const account = await initAuth();
    if (account) shell(account);
    else welcome();
  } catch (err) {
    console.error(err);
    welcome();
    toast(`Sign-in failed. ${err.message}`, "error");
  }
}

start();
