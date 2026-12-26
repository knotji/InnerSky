// Picture sheets have one interactive control, the button that returns to the result.
// Some in-app browsers treat <dialog> as an ordinary element.
export function openDialog(box: HTMLDialogElement) {
  if (box.hasAttribute("open")) return;
  if (typeof box.showModal === "function" && typeof box.close === "function") {
    box.showModal();
    return;
  }

  const previous = document.activeElement;
  const button = box.querySelector("button");
  const key = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog(box);
    } else if (event.key === "Tab") {
      event.preventDefault();
      button?.focus();
    }
  };
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("open", "");
  box.addEventListener("keydown", key);
  box.addEventListener("close", () => {
    box.removeEventListener("keydown", key);
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }, { once: true });
  button?.focus({ preventScroll: true });
}

export function closeDialog(box: HTMLDialogElement) {
  if (!box.hasAttribute("open")) return;
  if (typeof box.showModal === "function" && typeof box.close === "function") return box.close();
  box.removeAttribute("open");
  box.dispatchEvent(new Event("close"));
}
