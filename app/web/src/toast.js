import { h } from "./dom.js";

let region;
let timer;

/** Shows a short status message. Errors stay longer. */
export function toast(message, kind = "info") {
  if (!region) {
    region = h("div", { class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(region);
  }
  region.textContent = message;
  region.dataset.kind = kind;
  region.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => region.classList.remove("show"), kind === "error" ? 6000 : 2500);
}

/** Runs an action and shows its error message if it fails. */
export async function attempt(fn, success) {
  try {
    const result = await fn();
    if (success) toast(success);
    return result;
  } catch (err) {
    console.error(err);
    toast(err.message || "Something went wrong. Try again.", "error");
    return undefined;
  }
}
