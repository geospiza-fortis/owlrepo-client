const NO_TEXT = ["button", "checkbox", "file", "radio", "range", "submit"];

/** If people type into it, so a phone opens its keyboard. */
export function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !NO_TEXT.includes(target.type);
  return (
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}
