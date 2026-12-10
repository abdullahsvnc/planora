import { confirmButton, h } from "../dom.js";
import * as store from "../store.js";
import { attempt } from "../toast.js";

const edited = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function mountNotes(container) {
  let selectedId = null; // null = a new, unsaved note

  const list = h("ul", { role: "list", class: "note-list" });
  const title = h("input", { id: "note-title", maxlength: "200", placeholder: "Title", autocomplete: "off" });
  const body = h("textarea", { id: "note-body", maxlength: "10000", rows: "14", placeholder: "Write your note" });
  const heading = h("h2", { class: "note-heading" });
  const actions = h("div", { class: "note-actions" });
  const editor = h(
    "form",
    { class: "note-editor" },
    heading,
    h("label", { for: "note-title", class: "visually-hidden" }, "Title"),
    title,
    h("label", { for: "note-body", class: "visually-hidden" }, "Note"),
    body,
    actions,
  );
  editor.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { title: title.value, body: body.value };
    if (selectedId) {
      await attempt(() => store.updateNote(selectedId, data), "Note saved");
    } else {
      const note = await attempt(() => store.addNote(data), "Note saved");
      if (note) select(note.id);
    }
  });

  const newButton = h("button", { type: "button", class: "btn-secondary", onclick: () => select(null) }, "New note");
  container.replaceChildren(
    h(
      "div",
      { class: "notes-layout" },
      h("aside", { class: "notes-side" }, h("h1", {}, "Notes"), newButton, list),
      editor,
    ),
  );

  function select(id) {
    selectedId = id;
    const note = store.state.notes.find((n) => n.id === id);
    if (!note) selectedId = null;
    title.value = note?.title ?? "";
    body.value = note?.body ?? "";
    heading.textContent = note ? "Edit note" : "New note";
    const save = h("button", { type: "submit", class: "btn-primary" }, "Save note");
    // replaceChildren() would print a null child as the text "null", so add Delete only for saved notes.
    if (note) {
      const del = confirmButton("Delete note", "Click again to delete", async () => {
        const ok = await attempt(() => store.deleteNote(note.id), "Note deleted");
        if (ok !== undefined) select(null);
      });
      actions.replaceChildren(save, del);
    } else {
      actions.replaceChildren(save);
    }
    renderList();
    if (!note) title.focus();
  }

  function renderList() {
    const notes = [...store.state.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (!notes.length) {
      list.replaceChildren(h("li", { class: "empty" }, store.state.loaded ? "No notes yet. Write your first one here." : "Loading notes"));
      return;
    }
    list.replaceChildren(
      ...notes.map((n) =>
        h(
          "li",
          {},
          h(
            "button",
            {
              type: "button",
              class: "note-item",
              "aria-current": n.id === selectedId ? "true" : null,
              onclick: () => select(n.id),
            },
            h("span", { class: "note-item-title" }, n.title || "Untitled"),
            h("span", { class: "note-item-snippet" }, n.body.split("\n")[0].slice(0, 80)),
            h("time", { datetime: n.updatedAt }, `Edited ${edited.format(new Date(n.updatedAt))}`),
          ),
        ),
      ),
    );
  }

  select(null);
  return { update: renderList };
}
