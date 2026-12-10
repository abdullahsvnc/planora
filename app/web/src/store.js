// App state and the actions that change it. Views subscribe and re-render on change.
import { api } from "./api.js";

export const state = {
  tasks: [],
  notes: [],
  loaded: false,
  expandedTaskId: null,
};

const listeners = new Set();
export const subscribe = (fn) => listeners.add(fn);
export const emit = () => listeners.forEach((fn) => fn());

export async function loadAll() {
  const [tasks, notes] = await Promise.all([api("/tasks"), api("/notes")]);
  state.tasks = tasks;
  state.notes = notes;
  state.loaded = true;
  emit();
}

const replace = (list, item) => list.map((x) => (x.id === item.id ? item : x));

export async function addTask(data) {
  const task = await api("/tasks", { method: "POST", body: data });
  state.tasks.push(task);
  emit();
  return task;
}

export async function updateTask(id, patch) {
  const task = await api(`/tasks/${id}`, { method: "PATCH", body: patch });
  state.tasks = replace(state.tasks, task);
  emit();
  return task;
}

export async function deleteTask(id) {
  await api(`/tasks/${id}`, { method: "DELETE" });
  state.tasks = state.tasks.filter((t) => t.id !== id);
  if (state.expandedTaskId === id) state.expandedTaskId = null;
  emit();
}

export function setTaskFiles(id, files) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;
  task.files = files;
  emit();
}

export async function deleteFile(taskId, fileId) {
  await api(`/tasks/${taskId}/files/${fileId}`, { method: "DELETE" });
  const task = state.tasks.find((t) => t.id === taskId);
  if (task) setTaskFiles(taskId, task.files.filter((f) => f.id !== fileId));
}

export async function addNote(data) {
  const note = await api("/notes", { method: "POST", body: data });
  state.notes.push(note);
  emit();
  return note;
}

export async function updateNote(id, patch) {
  const note = await api(`/notes/${id}`, { method: "PATCH", body: patch });
  state.notes = replace(state.notes, note);
  emit();
  return note;
}

export async function deleteNote(id) {
  await api(`/notes/${id}`, { method: "DELETE" });
  state.notes = state.notes.filter((n) => n.id !== id);
  emit();
  return true;
}
