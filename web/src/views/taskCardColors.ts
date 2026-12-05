import type { CSSProperties } from "react";

export function taskCardColors(color: string): CSSProperties | undefined {
  if (!color) return undefined;
  return {
    "--task-card-tinted-background": `color-mix(in srgb, var(--task-card-background), ${color} 14%)`,
    "--task-card-tinted-border": `color-mix(in srgb, var(--task-card-border), ${color} 65%)`,
  } as CSSProperties;
}
