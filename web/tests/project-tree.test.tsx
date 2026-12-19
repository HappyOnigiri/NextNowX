import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureStatus } from "../src/gen/nnx/v1/nnx_pb";
import { webUISettingsKey } from "../src/i18n/settings";
import { ProjectTree } from "../src/views/ProjectTree";
import { makeFeature, makeProject } from "./factories";

const moveMocks = vi.hoisted(() => ({
  moveProject: vi.fn(),
  moveFeature: vi.fn(),
}));

vi.mock("../src/api", () => ({
  mutations: { moveProject: "moveProject", moveFeature: "moveFeature" },
}));

vi.mock("../src/hooks", () => ({
  useDomainMutation: (name: "moveProject" | "moveFeature") => ({
    mutate: moveMocks[name],
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
  }: {
    children: ReactNode;
    className?: string;
  }) => (
    <a href="#test" className={className}>
      {children}
    </a>
  ),
}));

const projects = [
  makeProject({ id: "P-1", title: "Delivery platform" }),
  makeProject({ id: "P-2", title: "Search revamp" }),
];

const features = [
  makeFeature({ id: "F-1", title: "Checkout", projectId: "P-1" }),
  makeFeature({
    id: "F-2",
    title: "Legacy checkout",
    projectId: "P-1",
    archived: true,
  }),
  makeFeature({
    id: "F-3",
    title: "Finished indexing",
    projectId: "P-2",
    displayStatus: FeatureStatus.COMPLETED,
  }),
  makeFeature({ id: "F-4", title: "Loose end", projectId: "P-2" }),
];

function tree() {
  return (
    <ProjectTree
      headingId="nav-projects-heading"
      projects={projects}
      features={features}
    />
  );
}

function childList(key: string) {
  return document.getElementById(`nav-tree-children-${key}`);
}

function stored(): unknown {
  const value = localStorage.getItem(webUISettingsKey);
  return value === null
    ? undefined
    : (JSON.parse(value) as { collapsedProjects?: unknown }).collapsedProjects;
}

describe("ProjectTree", () => {
  afterEach(cleanup);
  beforeEach(() => {
    localStorage.clear();
    moveMocks.moveProject.mockReset();
    moveMocks.moveFeature.mockReset();
  });

  // ツリーは作業中の集合、つまり進行中のプロジェクトと、その中で進行中の
  // feature だけを表す。それ以外はすべてタブの向こう側にある。
  it("shows only the features in flight and folds the rest away", () => {
    render(tree());

    expect(screen.getByText("Checkout")).toBeInTheDocument();
    expect(screen.queryByText("Legacy checkout")).not.toBeInTheDocument();
    expect(screen.queryByText("Finished indexing")).not.toBeInTheDocument();
    expect(screen.getByText("Loose end")).toBeInTheDocument();

    // 進行中のものがないプロジェクトも行は残るが、トグルは出さない。
    expect(
      screen.queryByRole("button", {
        name: "Expand or collapse Delivery platform",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Search revamp")).toBeInTheDocument();
  });

  it("keeps a project row that has nothing in flight", () => {
    render(
      <ProjectTree
        headingId="nav-projects-heading"
        projects={projects}
        features={[]}
      />,
    );
    expect(screen.getByText("Delivery platform")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Expand or collapse Delivery platform",
      }),
    ).not.toBeInTheDocument();
  });

  it("stores only the collapsed rows and restores them on the next mount", () => {
    const { unmount } = render(tree());
    const toggle = screen.getByRole("button", {
      name: "Expand or collapse Delivery platform",
    });

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(childList("P-1")).not.toHaveAttribute("hidden");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(childList("P-1")).toHaveAttribute("hidden");
    expect(stored()).toEqual(["P-1"]);

    unmount();
    render(tree());
    expect(
      screen.getByRole("button", {
        name: "Expand or collapse Delivery platform",
      }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(childList("P-1")).toHaveAttribute("hidden");
  });

  // 三角のマーカーを置かない代わりに、フォルダの開閉そのものが展開状態を示す。
  it("opens the folder glyph while the row is expanded", () => {
    render(tree());
    const toggle = screen.getByRole("button", {
      name: "Expand or collapse Delivery platform",
    });

    expect(toggle.querySelector("svg")).toHaveClass("lucide-folder-open");

    fireEvent.click(toggle);
    expect(toggle.querySelector("svg")).toHaveClass("lucide-folder");
  });

  // 展開できない行が開いて見えるのは誤りなので、トグルのない行は閉じたまま。
  it("keeps the folder closed on a row that cannot expand", () => {
    const { container } = render(
      <ProjectTree
        headingId="nav-projects-heading"
        projects={projects}
        features={[]}
      />,
    );
    const spacer = container.querySelector(".nav-tree-toggle-spacer");

    expect(spacer?.querySelector("svg")).toHaveClass("lucide-folder");
  });

  // 書き込みのたびに画面上の行から一覧を作り直すので、行がなくなった ID は
  // 次のトグルで消える。
  it("drops a stored ID that no longer names a row", () => {
    localStorage.setItem(
      webUISettingsKey,
      JSON.stringify({ collapsedProjects: ["P-1", "P-deleted"] }),
    );
    render(tree());

    fireEvent.click(
      screen.getByRole("button", { name: "Expand or collapse Search revamp" }),
    );
    expect(stored()).toEqual(["P-1", "P-2"]);
  });

  it("drops at the indicated position and sends the move to the server", () => {
    const { container, rerender, unmount } = render(tree());
    const grip = screen.getByRole("button", {
      name: "Reorder Delivery platform",
    });
    const target = screen.getByRole("link", { name: /Search revamp/ });
    const hitTest = vi.fn().mockReturnValue(target);
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: hitTest,
    });
    const start = { pointerId: 1, button: 0, clientY: 0 };
    const end = { pointerId: 1, clientY: 20 };
    try {
      fireEvent.pointerDown(grip, start);
      fireEvent.pointerMove(grip, end);
      expect(
        container.querySelector("[data-drop-edge='after']"),
      ).toHaveAttribute("data-tree-id", "P-2");
      fireEvent.pointerCancel(grip, end);
      expect(container.querySelector("[data-drop-edge]")).toBeNull();
      expect(moveMocks.moveProject).not.toHaveBeenCalled();

      fireEvent.pointerDown(grip, start);
      fireEvent.pointerMove(grip, end);
      fireEvent.pointerUp(grip, end);
      fireEvent.click(grip, { detail: 1 });
      expect(grip).toHaveAttribute("aria-pressed", "false");
      expect(moveMocks.moveProject).toHaveBeenCalledWith(
        { id: "P-1", anchorId: "P-2", edge: "after" },
        expect.anything(),
      );
      // 再取得が届くまでは、並べ替えた順をそのまま出す。
      expect(container.querySelector(".project-link")).toHaveTextContent(
        "Search revamp",
      );
      expect(container.querySelector("[data-drop-edge]")).toBeNull();
      expect(localStorage.getItem(webUISettingsKey)).toBeNull();
    } finally {
      Reflect.deleteProperty(document, "elementFromPoint");
    }

    // 並び順の正はサーバーなので、サーバーが返した順に従う。
    rerender(
      <ProjectTree
        headingId="nav-projects-heading"
        projects={[...projects].reverse()}
        features={features}
      />,
    );
    expect(container.querySelector(".project-link")).toHaveTextContent(
      "Search revamp",
    );
    unmount();
    const restored = render(tree());
    expect(restored.container.querySelector(".project-link")).toHaveTextContent(
      "Delivery platform",
    );
  });

  it("moves a feature with the keyboard relative to its visible neighbour", () => {
    const later = makeFeature({
      id: "F-5",
      title: "Returns",
      projectId: "P-1",
    });
    const { container } = render(
      <ProjectTree
        headingId="heading"
        projects={projects}
        features={[...features, later]}
      />,
    );
    const grip = screen.getByRole("button", { name: "Reorder Returns" });
    fireEvent.click(grip);
    fireEvent.keyDown(grip, { key: "ArrowUp" });
    expect(grip).toHaveFocus();
    expect(moveMocks.moveFeature).toHaveBeenCalledWith(
      { id: "F-5", anchorId: "F-1", edge: "before" },
      expect.anything(),
    );
    expect(
      screen.getByText("Returns moved to position 1 of 2."),
    ).toBeInTheDocument();
    expect(
      Array.from(
        container.querySelectorAll("#nav-tree-children-P-1 .feature-link span"),
        (label) => label.textContent,
      ),
    ).toEqual(["Returns", "Checkout"]);
    fireEvent.blur(grip);
    expect(grip).toHaveAttribute("aria-pressed", "false");
  });

  it("restores the server order and announces the error when the move fails", () => {
    moveMocks.moveProject.mockImplementation(
      (_input: unknown, options: { onError: (error: Error) => void }) => {
        options.onError(new Error("move refused"));
      },
    );
    const { container } = render(tree());
    const grip = screen.getByRole("button", {
      name: "Reorder Search revamp",
    });
    fireEvent.click(grip);
    fireEvent.keyDown(grip, { key: "ArrowUp" });
    expect(container.querySelector(".project-link")).toHaveTextContent(
      "Delivery platform",
    );
    expect(screen.getByText(/move refused/)).toBeInTheDocument();
  });
});
