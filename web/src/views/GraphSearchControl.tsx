import { Search, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { IconButton } from "./IconButton";
import { useCloseOnEscape } from "./useCloseOnEscape";
import type { GraphSearch } from "./useGraphSearch";

// ショートカットだけでは機能があることが伝わらないので、ツールバーにも入口を
// 置く。Cmd/Ctrl+F はその加速手段として添える。
export function GraphSearchControl({ search }: { search: GraphSearch }) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  // 閉じた後の焦点は、検索を開いたアイコンへ戻す。
  const wasOpened = useRef(search.opened);
  useEffect(() => {
    if (wasOpened.current && !search.opened) buttonRef.current?.focus();
    wasOpened.current = search.opened;
  }, [search.opened]);
  if (!search.opened)
    return (
      <IconButton
        icon={Search}
        label={t("workspace.searchTasks")}
        variant="secondary"
        iconOnly
        ref={buttonRef}
        onClick={search.open}
      />
    );
  return <GraphSearchField search={search} />;
}

// 日本語入力の変換を確定する Enter では移動しない。Safari は確定の keydown を
// compositionend の後に送り、isComposing が false なので keyCode でも見分ける。
function isComposing(event: globalThis.KeyboardEvent) {
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- Safari の変換確定を見分ける手段が他にない。
  return event.isComposing || event.keyCode === 229;
}

function GraphSearchField({ search }: { search: GraphSearch }) {
  const { t } = useTranslation();
  const { close, inputRef } = search;
  // 検索窓は Escape の重なりに乗せる。手前でダイアログが開いていれば、規約
  // どおりそちらが先に閉じる。
  useCloseOnEscape(close);
  useEffect(() => {
    inputRef.current?.focus();
  }, [inputRef]);
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || isComposing(event.nativeEvent)) return;
    event.preventDefault();
    search.step(event.shiftKey ? "previous" : "next");
  }
  return (
    <div className="graph-search" role="search">
      <Search aria-hidden="true" focusable="false" size={14} />
      <input
        ref={inputRef}
        type="text"
        className="graph-search-input"
        value={search.input}
        aria-label={t("workspace.searchLabel")}
        aria-describedby="graph-search-count"
        placeholder={t("workspace.searchPlaceholder")}
        autoComplete="off"
        onChange={(event) => {
          search.change(event.currentTarget.value);
        }}
        onKeyDown={handleKeyDown}
      />
      <span
        className="graph-search-count"
        id="graph-search-count"
        aria-live="polite"
        aria-atomic="true"
      >
        <GraphSearchCount search={search} />
      </span>
      <IconButton
        icon={X}
        label={t("workspace.searchClose")}
        variant="quiet"
        size="compact"
        iconOnly
        onClick={close}
      />
    </div>
  );
}

function GraphSearchCount({ search }: { search: GraphSearch }) {
  const { t } = useTranslation();
  const { matchCount, position, current } = search;
  if (matchCount === undefined) return null;
  if (position === undefined)
    return t("workspace.searchMatchCount", { count: matchCount });
  return (
    <>
      <span>
        {t("workspace.searchMatchPosition", { position, total: matchCount })}
      </span>
      {current && (
        <span className="graph-search-current">
          {t("workspace.searchCurrentTask", {
            id: current.id,
            title: current.title,
          })}
        </span>
      )}
    </>
  );
}
