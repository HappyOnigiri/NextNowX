import { cleanup, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureGraph } from "../src/views/FeatureGraph";
import { makeTask } from "./factories";
import { graphMocks, resetGraphMocks } from "./featureGraphHarness";

vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("../src/api", async () =>
  (await import("./featureGraphHarness")).apiMock(),
);
vi.mock("@xyflow/react", async () =>
  (await import("./featureGraphHarness")).xyflowMock(),
);
vi.mock("../src/i18n/settings", async () =>
  (await import("./featureGraphHarness")).settingsMock(),
);
vi.mock("../src/views/useGraphLayout", async () =>
  (await import("./featureGraphHarness")).graphLayoutMock(),
);
vi.mock("../src/hooks", async () =>
  (await import("./featureGraphHarness")).hooksMock(),
);

const props: ComponentProps<typeof FeatureGraph> = {
  tasks: [makeTask({ id: "T-1" }), makeTask({ id: "T-2" })],
  dependencies: [],
  pullRequests: new Map(),
  documentsByTask: new Map(),
  onEditTask: vi.fn(),
  onPreviewDocument: vi.fn(),
  onCreateTask: vi.fn(),
};

function layoutWith(ids: string[], layoutPending = false) {
  graphMocks.useGraphLayout.mockReturnValue({
    frames: [],
    edgeRoutes: new Map(),
    nodes: ids.map((id) => ({ id, type: "task", data: {} })),
    layoutError: undefined,
    layoutPending,
    retryLayout: vi.fn(),
  });
}

// 直近の中央寄せがどのノードを対象にしたかを返す。
const centeredIds = () => {
  const [nodes] = (graphMocks.flow.getNodesBounds.mock.calls.at(-1) ??
    []) as unknown as [{ id: string }[]];
  return nodes.map((node) => node.id);
};

describe("graph search viewport", () => {
  afterEach(cleanup);
  beforeEach(() => {
    resetGraphMocks();
    layoutWith(["T-1", "T-2"]);
  });

  it("stays put while matches change and moves only on request", () => {
    const { setCenter } = graphMocks.flow;
    const view = render(<FeatureGraph {...props} />);
    expect(setCenter).toHaveBeenCalledOnce();

    view.rerender(
      <FeatureGraph
        {...props}
        searchHighlight={{ matchedIds: new Set(["T-2"]), currentId: undefined }}
      />,
    );
    expect(setCenter).toHaveBeenCalledOnce();

    view.rerender(
      <FeatureGraph {...props} searchTarget={{ taskId: "T-2", sequence: 1 }} />,
    );
    expect(setCenter).toHaveBeenCalledTimes(2);
    expect(centeredIds()).toEqual(["T-2"]);
    expect(setCenter).toHaveBeenLastCalledWith(0, 0, {
      zoom: 1,
      interpolate: "linear",
      duration: 0,
    });

    // データの取り直しは同じ指示のままノードを作り直す。
    layoutWith(["T-1", "T-2"]);
    view.rerender(
      <FeatureGraph {...props} searchTarget={{ taskId: "T-2", sequence: 1 }} />,
    );
    expect(setCenter).toHaveBeenCalledTimes(2);

    // 一致が 1 件でも、もう一度求めれば同じタスクへ戻る。
    view.rerender(
      <FeatureGraph {...props} searchTarget={{ taskId: "T-2", sequence: 2 }} />,
    );
    expect(setCenter).toHaveBeenCalledTimes(3);
  });

  it("waits for the layout that places the requested task", () => {
    const { setCenter } = graphMocks.flow;
    const target = { taskId: "T-2", sequence: 1 };
    layoutWith(["T-1"]);
    const view = render(<FeatureGraph {...props} searchTarget={target} />);
    expect(centeredIds()).toEqual(["T-1"]);

    layoutWith(["T-1", "T-2"], true);
    view.rerender(<FeatureGraph {...props} searchTarget={target} />);
    expect(centeredIds()).toEqual(["T-1", "T-2"]);

    layoutWith(["T-1", "T-2"]);
    view.rerender(<FeatureGraph {...props} searchTarget={target} />);
    expect(centeredIds()).toEqual(["T-2"]);
    expect(setCenter).toHaveBeenCalledTimes(3);
  });
});
