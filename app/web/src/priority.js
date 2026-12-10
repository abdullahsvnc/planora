import { h } from "./dom.js";

export const PRIORITIES = ["low", "medium", "high"];
const LABEL = { low: "Low", medium: "Medium", high: "High" };

/** The priority word with a highlighter stroke behind it. */
export const priorityMark = (p) => h("span", { class: `mark mark-${p}` }, LABEL[p]);

/** Radio buttons styled as highlighter marks. */
export function priorityPicker(name, selected = "medium") {
  return h(
    "fieldset",
    { class: "priority-picker" },
    h("legend", {}, "Priority"),
    PRIORITIES.map((p) =>
      h(
        "label",
        { class: `mark-option mark-option-${p}` },
        h("input", { type: "radio", name, value: p, checked: p === selected }),
        h("span", { class: `mark mark-${p}` }, LABEL[p]),
      ),
    ),
  );
}
