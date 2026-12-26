import type { KeyboardEvent } from "react";

export function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229 ||
    event.defaultPrevented
  )
    return;
  event.preventDefault();
  const form = event.currentTarget.form;
  const submit = form?.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  if (!event.repeat && form && submit && !submit.disabled)
    form.requestSubmit(submit);
}
