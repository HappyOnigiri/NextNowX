import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TaskDisplayState, type Snapshot } from "../src/gen/nnx/v1/nnx_pb";
import type { FeatureGraph } from "../src/views/FeatureGraph";
import { FeatureWorkspace } from "../src/views/FeatureWorkspace";
import {
  makeDependency,
  makeFeature,
  makeSnapshot,
  makeTask,
  makeTaskGroup,
} from "./factories";

type GraphProps = ComponentProps<typeof FeatureGraph>;

const searchMocks = vi.hoisted(() => ({
  snapshot: { data: undefined as Snapshot | undefined, isPending: false },
  graph: undefined as GraphProps | undefined,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => (
    <a href="#test">{children}</a>
  ),
  useNavigate: () => vi.fn(),
  useParams: () => ({ featureId: "feature-1" }),
  useSearch: () => ({}),
}));
vi.mock("../src/api", () => ({ mutations: {} }));
vi.mock("../src/hooks", () => ({
  useSnapshot: () => searchMocks.snapshot,
  useDomainMutation: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock("../src/views/FeatureGraph", () => ({
  FeatureGraph: (props: GraphProps) => {
    searchMocks.graph = props;
    return (
      <>
        <button
          onClick={() => {
            props.onEditTask("T-2");
          }}
        >
          Mock edit task
        </button>
        <button
          onClick={() => {
            props.onCreateTask();
          }}
        >
          Mock create task
        </button>
      </>
    );
  },
}));
vi.mock("../src/views/TaskInspector", () => ({
  TaskInspector: () => <aside aria-label="Mock task inspector" />,
}));
vi.mock("../src/views/CreateTaskDialog", () => ({
  CreateTaskDialog: () => <div role="dialog" aria-label="Mock create task" />,
}));

const notStarted = TaskDisplayState.NOT_STARTED;

// サーバーの並びは ID 順とは限らないので、移動の順と取り違えない並びで渡す。
function searchSnapshot() {
  return makeSnapshot({
    features: [makeFeature()],
    tasks: [
      makeTask({ id: "T-10", title: "Ship docs", displayState: notStarted }),
      makeTask({
        id: "T-3",
        title: "Ship schema",
        displayState: TaskDisplayState.COMPLETED,
      }),
      makeTask({
        id: "T-2",
        title: "Ship API",
        displayState: notStarted,
        groupId: "group-1",
      }),
      makeTask({ id: "T-1", title: "Announce", displayState: notStarted }),
    ],
    taskGroups: [
      makeTaskGroup(),
      makeTaskGroup({ id: "group-2", name: "Empty group" }),
    ],
    dependencies: [
      makeDependency({ blockerTaskId: "T-3", blockedTaskId: "T-10" }),
    ],
  });
}

function graph() {
  if (!searchMocks.graph) throw new Error("graph was not rendered");
  return searchMocks.graph;
}
const matched = () => [...(graph().searchHighlight?.matchedIds ?? [])];
const field = () =>
  screen.getByRole("textbox", { name: "Search tasks on this graph" });

function search(value: string) {
  fireEvent.keyDown(window, { key: "f", metaKey: true });
  fireEvent.change(field(), { target: { value } });
}

function enter(init: KeyboardEventInit = {}) {
  fireEvent.keyDown(field(), { key: "Enter", ...init });
  return graph().searchTarget?.taskId;
}

describe("graph search", () => {
  afterEach(cleanup);
  beforeEach(() => {
    localStorage.clear();
    searchMocks.snapshot.data = searchSnapshot();
  });

  it("highlights matches without changing what the layout reads", () => {
    render(<FeatureWorkspace />);
    const before = graph();
    fireEvent.click(screen.getByRole("button", { name: "Search tasks" }));
    expect(field()).toHaveFocus();
    // 検索語が空の間は、全件一致とも 0 件とも表示しない。
    expect(document.querySelector(".graph-search-count")).toBeEmptyDOMElement();
    expect(matched()).toEqual([]);

    fireEvent.change(field(), { target: { value: "SHIP" } });
    expect(matched()).toEqual(["T-2", "T-3", "T-10"]);
    expect(screen.getByText("3 matches")).toBeInTheDocument();
    // 入力だけでは移動の指示を出さない。
    expect(graph().searchTarget).toBeUndefined();
    // レイアウトは同一性で再配置を決めるので、値ではなく参照を比べる。
    expect(graph().tasks).toBe(before.tasks);
    expect(graph().dependencies).toBe(before.dependencies);
    expect(graph().hiddenDependencies).toBe(before.hiddenDependencies);
    expect(graph().groups).toBe(before.groups);
    expect(graph().pullRequests).toBe(before.pullRequests);
    expect(graph().documentsByTask).toBe(before.documentsByTask);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("textbox", { name: "Search tasks on this graph" }),
    ).not.toBeInTheDocument();
    expect(matched()).toEqual([]);
    expect(screen.getByRole("button", { name: "Search tasks" })).toHaveFocus();
  });

  it("steps through matches in task ID order and wraps at both ends", () => {
    render(<FeatureWorkspace />);
    search("ship");
    expect(enter()).toBe("T-2");
    expect(graph().searchHighlight?.currentId).toBe("T-2");
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    // 焦点は検索欄に残り、移動先の名前は件数の読み上げが伝える。
    const announced = document.querySelector(
      '.graph-search [aria-live="polite"]',
    );
    expect(announced).toHaveTextContent(
      "1 of 3Current search match: T-2 Ship API",
    );
    expect(enter()).toBe("T-3");
    expect(announced).toHaveTextContent(
      "2 of 3Current search match: T-3 Ship schema",
    );
    expect(field()).toHaveFocus();
    expect(enter()).toBe("T-10");
    expect(enter()).toBe("T-2");
    expect(enter({ shiftKey: true })).toBe("T-10");
    expect(enter({ shiftKey: true })).toBe("T-3");
  });

  it("starts over when the search text changes", () => {
    render(<FeatureWorkspace />);
    search("ship");
    enter();
    enter();
    const sequence = graph().searchTarget?.sequence ?? 0;

    fireEvent.change(field(), { target: { value: "ship " } });
    expect(graph().searchTarget).toBeUndefined();
    expect(screen.getByText("3 matches")).toBeInTheDocument();
    expect(enter({ shiftKey: true })).toBe("T-10");
    // 番号まで戻ると、グラフ側で処理済みの指示と区別できなくなる。
    expect(graph().searchTarget?.sequence).toBeGreaterThan(sequence);
  });

  it("issues a new request when the only match is asked for again", () => {
    render(<FeatureWorkspace />);
    search("announce");
    expect(screen.getByText("1 match")).toBeInTheDocument();
    expect(enter()).toBe("T-1");
    const first = graph().searchTarget;
    expect(enter()).toBe("T-1");
    expect(graph().searchTarget).not.toEqual(first);
  });

  it.each([
    ["during composition", { isComposing: true }],
    ["right after composition on Safari", { keyCode: 229 }],
  ])("ignores the Enter that confirms a conversion %s", (_when, init) => {
    render(<FeatureWorkspace />);
    search("ship");
    expect(enter(init)).toBeUndefined();
    expect(enter()).toBe("T-2");
  });

  it("leaves hidden completed tasks out of the count and the stops", () => {
    render(<FeatureWorkspace />);
    search("ship");
    enter();
    expect(enter()).toBe("T-3");

    fireEvent.click(screen.getByRole("switch", { name: "Hide completed" }));
    // 移動先が隠れたら未選択に戻る。
    expect(graph().searchTarget).toBeUndefined();
    expect(matched()).toEqual(["T-2", "T-10"]);
    expect(screen.getByText("2 matches")).toBeInTheDocument();
    expect(enter()).toBe("T-2");
    expect(enter()).toBe("T-10");
    expect(enter()).toBe("T-2");
  });

  it("does not bring back the position of a match that was hidden", () => {
    render(<FeatureWorkspace />);
    search("ship");
    enter();
    expect(enter()).toBe("T-3");

    const toggle = screen.getByRole("switch", { name: "Hide completed" });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(matched()).toEqual(["T-2", "T-3", "T-10"]);
    expect(graph().searchTarget).toBeUndefined();
    expect(graph().searchHighlight?.currentId).toBeUndefined();
    expect(screen.getByText("3 matches")).toBeInTheDocument();
    expect(enter()).toBe("T-2");
  });

  it("keeps the graph and reports zero when nothing matches", () => {
    render(<FeatureWorkspace />);
    search("nothing here");
    expect(graph().tasks).toHaveLength(4);
    expect(graph().groups).toHaveLength(2);
    expect(screen.getByText("0 matches")).toBeInTheDocument();
    expect(enter()).toBeUndefined();
  });

  it("keeps the inspector open when the selected task does not match", () => {
    render(<FeatureWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Mock edit task" }));
    search("announce");
    expect(matched()).toEqual(["T-1"]);
    expect(
      screen.getByRole("complementary", { name: "Mock task inspector" }),
    ).toBeInTheDocument();
  });

  it("leaves the browser shortcut alone while a dialog is in front", () => {
    render(<FeatureWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Mock create task" }));
    const event = new KeyboardEvent("keydown", {
      key: "f",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(
      screen.queryByRole("textbox", { name: "Search tasks on this graph" }),
    ).not.toBeInTheDocument();
  });
});
