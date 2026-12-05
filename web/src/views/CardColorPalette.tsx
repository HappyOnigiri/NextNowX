import { Check } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { taskGroupColors } from "./taskGroupColors";

const cardColorPalette = [
  { name: "slate", value: "#64748b" },
  { name: "blue", value: "#3b82f6" },
  { name: "teal", value: "#14b8a6" },
  { name: "lime", value: "#65a30d" },
  { name: "amber", value: "#d97706" },
  { name: "purple", value: "#8b5cf6" },
  { name: "pink", value: "#db2777" },
] as const;

export function CardColorPalette({
  color,
  savedColor,
  onChange,
  disabled,
}: {
  color: string;
  savedColor: string;
  onChange: (color: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const name = useId();
  const options: { label: string; value: string }[] = [
    { label: t("cardColor.defaultColor"), value: "" },
    ...cardColorPalette.map(({ name, value }) => ({
      label: t(`cardColor.paletteColors.${name}`),
      value,
    })),
  ];
  if (savedColor && !options.some(({ value }) => value === savedColor)) {
    options.push({
      label: t("cardColor.savedColor", { color: savedColor }),
      value: savedColor,
    });
  }

  return (
    <fieldset className="card-color-palette" disabled={disabled}>
      <legend>{t("cardColor.label")}</legend>
      <div className="card-color-options">
        {options.map(({ label, value }) => (
          <label key={value} title={label}>
            <input
              type="radio"
              name={name}
              aria-label={label}
              value={value}
              checked={color === value}
              onChange={() => {
                onChange(value);
              }}
            />
            <span className="card-color-swatch" style={taskGroupColors(value)}>
              <Check size={14} aria-hidden="true" />
              {value === "" && label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
