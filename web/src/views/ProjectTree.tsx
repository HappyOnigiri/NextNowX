import { Link } from "@tanstack/react-router";
import { GripVertical } from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { mutations, type MoveInput } from "../api";
import { isActiveFeature } from "../feature-status";
import type { Feature, Project } from "../gen/nnx/v1/nnx_pb";
import { useDomainMutation } from "../hooks";
import { formatError } from "../i18n/domain";
import {
  readCollapsedProjects,
  writeCollapsedProjects,
} from "../i18n/settings";
import { featuresInProject } from "../project";
import { EntityIcon } from "./EntityIcon";
import {
  useSidebarDrag,
  type SidebarDrop,
  type SidebarItem,
} from "./useSidebarDrag";

interface TreeRow {
  projectId: string;
  title: string;
  features: Feature[];
}

// PendingOrder は送信中の並べ替えを、送信時点のサーバー順（basis）とともに持つ。
interface PendingOrder {
  scope: string;
  basis: string;
  ids: string[];
}

function ordered<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const byID = new Map(items.map((item) => [item.id, item]));
  const result = ids.flatMap((id) => byID.get(id) ?? []);
  return result.length === items.length ? result : items;
}

function orderKey(items: { id: string }[]) {
  return items.map((item) => item.id).join(" ");
}

// 並び順の正はサーバーにある。送信から再取得までの間だけ、サーバー順が送信時点
// のままなら並べ替えた順を出し、サーバー順が変わるか送信に失敗したら捨てる。
function useSidebarOrder(projects: Project[], features: Feature[]) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingOrder>();
  const [announcement, setAnnouncement] = useState("");
  const moveProject = useDomainMutation(mutations.moveProject);
  const moveFeature = useDomainMutation(mutations.moveFeature);
  function arrange<T extends { id: string }>(scope: string, items: T[]): T[] {
    if (pending?.scope !== scope || pending.basis !== orderKey(items))
      return items;
    return ordered(items, pending.ids);
  }
  const rows: TreeRow[] = arrange("", projects).map((project) => ({
    projectId: project.id,
    title: project.title,
    features: arrange(
      project.id,
      featuresInProject(features, project.id).filter(isActiveFeature),
    ),
  }));

  function serverOrder(scope: string) {
    if (scope === "") return orderKey(projects);
    return orderKey(featuresInProject(features, scope).filter(isActiveFeature));
  }

  function siblings(scope: string) {
    if (scope === "") return rows.map((row) => row.projectId);
    return (
      rows
        .find((row) => row.projectId === scope)
        ?.features.map((feature) => feature.id) ?? []
    );
  }

  function reorder(source: SidebarItem, drop: SidebarDrop) {
    const { scope, id, title } = source;
    const ids = siblings(scope);
    if (!ids.includes(id) || !ids.includes(drop.id) || id === drop.id) return;
    const next = ids.filter((current) => current !== id);
    const position = next.indexOf(drop.id) + (drop.edge === "after" ? 1 : 0);
    if (position === ids.indexOf(id)) return;
    next.splice(position, 0, id);

    const basis = serverOrder(scope);
    setPending({ scope, basis, ids: next });
    const input: MoveInput = { id, anchorId: drop.id, edge: drop.edge };
    const options = {
      onError: (error: Error) => {
        setPending((current) => (current?.ids === next ? undefined : current));
        setAnnouncement(formatError(error, t));
      },
    };
    setAnnouncement(
      t("nav.reordered", { title, position: position + 1, total: ids.length }),
    );
    if (scope === "") moveProject.mutate(input, options);
    else moveFeature.mutate(input, options);
  }

  function moveBy(item: SidebarItem, delta: number) {
    const ids = siblings(item.scope);
    const id = ids[ids.indexOf(item.id) + delta];
    if (id) reorder(item, { id, edge: delta < 0 ? "before" : "after" });
  }

  return { rows, announcement, reorder, moveBy };
}

type SidebarPointer = ReturnType<typeof useSidebarDrag>;

function itemProps(pointer: SidebarPointer, scope: string, id: string) {
  const drag = pointer.drag?.source.scope === scope ? pointer.drag : undefined;
  return {
    "data-tree-scope": scope,
    "data-tree-id": id,
    "data-dragging": drag?.source.id === id ? true : undefined,
    "data-drop-edge": drag?.drop?.id === id ? drag.drop.edge : undefined,
  };
}

export function ProjectTree({
  headingId,
  projects,
  features,
}: {
  headingId: string;
  projects: Project[];
  features: Feature[];
}) {
  const { t } = useTranslation();
  const instructionsId = useId();
  const [collapsed, setCollapsed] = useState(readCollapsedProjects);
  const { rows, announcement, reorder, moveBy } = useSidebarOrder(
    projects,
    features,
  );
  const pointer = useSidebarDrag(reorder);

  function toggle(key: string) {
    // 現在の行から作り直して、削除済みプロジェクトの ID を取り除く。
    const next = rows
      .map((row) => row.projectId)
      .filter((id) =>
        id === key ? !collapsed.includes(id) : collapsed.includes(id),
      );
    setCollapsed(next);
    writeCollapsedProjects(next);
  }

  function grip(item: SidebarItem) {
    return (
      <SidebarGrip
        item={item}
        instructionsId={instructionsId}
        pointer={pointer}
        moveBy={moveBy}
      />
    );
  }

  return (
    <>
      <span className="nav-tree-announcement" id={instructionsId}>
        {t("nav.reorderInstructions")}
      </span>
      <span
        aria-atomic="true"
        aria-live="polite"
        className="nav-tree-announcement"
      >
        {announcement}
      </span>
      <ul aria-labelledby={headingId} className="nav-tree">
        {rows.map((row) => {
          const id = row.projectId;
          const expanded = !collapsed.includes(id);
          const childrenId = `nav-tree-children-${id}`;
          return (
            <li key={id} {...itemProps(pointer, "", id)}>
              <div className="nav-tree-row">
                <ProjectToggle
                  row={row}
                  expanded={expanded}
                  childrenId={childrenId}
                  onToggle={() => {
                    toggle(id);
                  }}
                />
                <ProjectRowLink row={row}>
                  <span>{row.title}</span>
                  <b>{row.features.length}</b>
                </ProjectRowLink>
                {rows.length > 1 && grip({ scope: "", id, title: row.title })}
              </div>
              {/* 折りたたみ中もリストを DOM に残し、aria-controls の参照先を保つ。 */}
              <ul
                className="nav-tree-children"
                hidden={!expanded}
                id={childrenId}
              >
                {row.features.map((feature) => (
                  <li key={feature.id} {...itemProps(pointer, id, feature.id)}>
                    <div className="nav-tree-feature-row">
                      <FeatureRowLink feature={feature} />
                      {row.features.length > 1 &&
                        grip({
                          scope: id,
                          id: feature.id,
                          title: feature.title,
                        })}
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function SidebarGrip({
  item,
  instructionsId,
  pointer,
  moveBy,
}: {
  item: SidebarItem;
  instructionsId: string;
  pointer: SidebarPointer;
  moveBy: (item: SidebarItem, delta: number) => void;
}) {
  const { t } = useTranslation();
  const [pressed, setPressed] = useState(false);
  const label = t("nav.reorder", { title: item.title });

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" || event.key === "Tab") {
      pointer.cancel();
      setPressed(false);
      return;
    }
    if (!pressed || (event.key !== "ArrowUp" && event.key !== "ArrowDown"))
      return;
    event.preventDefault();
    const handle = event.currentTarget;
    flushSync(() => {
      moveBy(item, event.key === "ArrowUp" ? -1 : 1);
    });
    handle.focus();
  }

  return (
    <button
      aria-describedby={instructionsId}
      aria-label={label}
      aria-pressed={pressed}
      className="nav-tree-grip"
      onBlur={() => {
        setPressed(false);
      }}
      onClick={(event) => {
        if (event.detail && pointer.wasDragged()) return;
        setPressed(!pressed);
      }}
      onKeyDown={handleKey}
      onLostPointerCapture={pointer.interrupt}
      onPointerCancel={pointer.interrupt}
      onPointerDown={(event) => {
        pointer.start(event, item);
      }}
      onPointerMove={pointer.move}
      onPointerUp={pointer.end}
      title={label}
      type="button"
    >
      <GripVertical aria-hidden="true" size={14} />
    </button>
  );
}

function ProjectToggle({
  row,
  expanded,
  childrenId,
  onToggle,
}: {
  row: TreeRow;
  expanded: boolean;
  childrenId: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  if (!row.features.length) {
    return (
      <span className="nav-tree-toggle-spacer">
        <EntityIcon kind="project" size={14} />
      </span>
    );
  }
  const label = t("nav.toggleProject", { title: row.title });
  // 専用の三角を置かず、フォルダの開閉そのもので状態を示す。
  return (
    <button
      aria-controls={childrenId}
      aria-expanded={expanded}
      aria-label={label}
      className="nav-tree-toggle"
      onClick={onToggle}
      title={label}
      type="button"
    >
      <EntityIcon kind="project" open={expanded} size={14} />
    </button>
  );
}

function ProjectRowLink({
  row,
  children,
}: {
  row: TreeRow;
  children: ReactNode;
}) {
  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: row.projectId }}
      search={{ features: "active" } as const}
      className="feature-link project-link"
      activeProps={{ "data-active": true }}
    >
      {children}
    </Link>
  );
}

function FeatureRowLink({ feature }: { feature: Feature }) {
  return (
    <Link
      to="/features/$featureId"
      params={{ featureId: feature.id }}
      className="feature-link"
      activeProps={{ "data-active": true }}
      // 行は feature がどこでも使うのと同じグリフを持つので、状態は別の印では
      // なくアイコンの色に乗せる。
      data-state={
        feature.conflictCount ? "conflict" : feature.readyCount ? "ready" : ""
      }
    >
      <EntityIcon kind="feature" size={14} />
      <span>{feature.title}</span>
      <b>
        {feature.finishedCount}/{feature.taskCount}
      </b>
    </Link>
  );
}
