import type { MouseEvent } from "react";

export function showOverflowTitle({ currentTarget }: MouseEvent<HTMLElement>) {
  const { clientHeight, clientWidth, scrollHeight, scrollWidth, textContent } =
    currentTarget;
  if (scrollWidth > clientWidth || scrollHeight > clientHeight) {
    currentTarget.title = textContent;
  } else {
    currentTarget.removeAttribute("title");
  }
}
