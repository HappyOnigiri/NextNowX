import { useEffect, useState, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";

const gap = 6;
const viewportMargin = 8;

export function useOverflowTooltip(text: string) {
  const [anchor, setAnchor] = useState<DOMRect>();
  const hide = () => {
    setAnchor(undefined);
  };
  const show = ({ currentTarget }: SyntheticEvent<HTMLElement>) => {
    const { clientHeight, clientWidth, scrollHeight, scrollWidth } =
      currentTarget;
    if (scrollWidth > clientWidth || scrollHeight > clientHeight) {
      setAnchor(currentTarget.getBoundingClientRect());
    }
  };

  useEffect(() => {
    if (!anchor) return;
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAnchor(undefined);
    };
    const dismiss = () => {
      setAnchor(undefined);
    };
    window.addEventListener("keydown", dismissOnEscape);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("wheel", dismiss, { passive: true });
    return () => {
      window.removeEventListener("keydown", dismissOnEscape);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("wheel", dismiss);
    };
  }, [anchor]);

  // body に描画し、グラフの拡大縮小やカードの overflow で切り取られないようにする。
  const tooltip = anchor
    ? createPortal(
        <span
          className="task-title-tooltip"
          role="tooltip"
          ref={(element) => {
            if (!element) return;
            const { offsetWidth, offsetHeight } = element;
            const left = Math.min(
              anchor.left,
              document.documentElement.clientWidth -
                offsetWidth -
                viewportMargin,
            );
            const below = anchor.bottom + gap;
            const top =
              below + offsetHeight <= window.innerHeight - viewportMargin
                ? below
                : anchor.top - offsetHeight - gap;
            element.style.left = `${Math.max(viewportMargin, left)}px`;
            element.style.top = `${Math.max(viewportMargin, top)}px`;
          }}
        >
          {text}
        </span>,
        document.body,
      )
    : null;

  return {
    triggerProps: {
      onMouseEnter: show,
      onMouseLeave: hide,
      onFocus: show,
      onBlur: hide,
    },
    tooltip,
  };
}
