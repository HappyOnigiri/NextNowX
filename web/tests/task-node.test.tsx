import { act, fireEvent, render, screen } from "@testing-library/react";
import { ReactFlowProvider, type NodeProps } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";
import {
  DocumentKind,
  TaskBlockLabel,
  TaskDisplayState,
} from "../src/gen/nnx/v1/nnx_pb";
import { GraphSearchHighlightContext } from "../src/views/graphSearch";
import {
  TaskGroupNode,
  TaskNode,
  type TaskFlowNode,
} from "../src/views/TaskNode";

describe("TaskNode", () => {
  it.each([
    ["card", false, ".task-node"],
    ["group row", true, ".graph-group-row"],
  ])("marks a search match on a %s", (_kind, compact, selector) => {
    const props = {
      id: "T-1",
      data: {
        title: "Ship API",
        compact,
        color: "",
        assignee: "",
        state: TaskDisplayState.NOT_STARTED,
        blockLabels: [],
        documents: [],
      },
    } as unknown as NodeProps<TaskFlowNode>;
    const node = (matchedIds: string[], currentId?: string) => (
      <ReactFlowProvider>
        <GraphSearchHighlightContext.Provider
          value={{ matchedIds: new Set(matchedIds), currentId }}
        >
          <TaskNode {...props} />
        </GraphSearchHighlightContext.Provider>
      </ReactFlowProvider>
    );
    const { container, rerender, unmount } = render(node(["T-2"], "T-2"));
    const element = container.querySelector(selector);
    expect(element).not.toHaveClass("is-search-match");
    expect(screen.queryByText("Search match")).not.toBeInTheDocument();

    rerender(node(["T-1", "T-2"], "T-2"));
    expect(element).toHaveClass("is-search-match");
    expect(element).not.toHaveClass("is-search-current");
    expect(screen.getByText("Search match")).toBeInTheDocument();

    rerender(node(["T-1", "T-2"], "T-1"));
    expect(element).toHaveClass("is-search-match", "is-search-current");
    expect(screen.getByText("Current search match")).toBeInTheDocument();
    unmount();
  });

  it("renders group ports for display-only dependencies", () => {
    const { container } = render(
      <ReactFlowProvider>
        <TaskGroupNode
          id="group-1"
          data={{
            incomingPorts: [{ id: "edge-target", top: 48 }],
            outgoingPorts: [{ id: "edge-source", top: 72 }],
          }}
          selected={false}
          isConnectable={false}
          zIndex={0}
          dragging={false}
          draggable={false}
          selectable={false}
          deletable={false}
          type="taskGroup"
          positionAbsoluteX={0}
          positionAbsoluteY={0}
        />
      </ReactFlowProvider>,
    );
    expect(container.querySelectorAll(".task-edge-port")).toHaveLength(2);
    expect(container.querySelector(".task-edge-port.connectable")).toBeNull();
  });

  it("shows and copies the task ID and supports adding references", async () => {
    const onEdit = vi.fn();
    const onPreview = vi.fn();
    const onAddReference = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const markdown = {
      id: "doc-md",
      kind: DocumentKind.LOCAL_FILE,
      title: "Rollout plan",
      locator: "docs/rollout.md",
      isImplementationPlan: true,
    };
    const props = {
      id: "T-42",
      data: {
        title: "Merge billing schema",
        color: "#a1b2c3",
        assignee: "Carol",
        state: TaskDisplayState.IN_REVIEW,
        dormant: false,
        blocked: false,
        blockLabels: [TaskBlockLabel.CONFLICT, TaskBlockLabel.CI_FAILED],
        hasImplementationPlan: true,
        stale: true,
        syncError: "",
        pullRequest: {
          label: "acme/api #42",
          url: "https://github.com/acme/api/pull/42",
        },
        documents: [
          markdown,
          {
            id: "doc-url",
            kind: DocumentKind.URL,
            title: "Runbook",
            locator: "https://example.com/runbook",
            isImplementationPlan: false,
          },
        ],
        incomingPorts: [{ id: "edge-target", top: 44 }],
        outgoingPorts: [{ id: "edge-source", top: 92 }],
        readOnly: false,
        onEdit,
        onPreview,
        onAddReference,
      },
      selected: true,
      isConnectable: true,
      zIndex: 0,
      dragging: false,
      draggable: false,
      selectable: true,
      deletable: false,
      type: "task",
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
    } as NodeProps<TaskFlowNode>;
    const { container, rerender } = render(
      <ReactFlowProvider>
        <TaskNode {...props} />
      </ReactFlowProvider>,
    );
    const taskIdButton = screen.getByRole("button", { name: "Copy Task ID" });
    expect(taskIdButton).toHaveTextContent("T-42");
    expect(taskIdButton.querySelector("svg")).not.toBeInTheDocument();
    const taskActions = container.querySelector(".task-node-actions");
    expect(taskActions).toHaveClass("nodrag", "nopan");
    expect(taskActions?.firstElementChild).toContainElement(taskIdButton);
    await act(async () => {
      fireEvent.click(taskIdButton);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith("T-42");
    expect(taskIdButton).toHaveClass("is-copied");
    expect(taskIdButton).toHaveAccessibleName("Copied");
    expect(screen.getByText("Merge billing schema")).toBeInTheDocument();
    expect(screen.getByText("Carol")).toBeInTheDocument();
    expect(screen.queryByText("READY")).not.toBeInTheDocument();
    expect(container.querySelector(".state-in-review")).toHaveClass(
      "is-selected",
    );
    expect(
      container.querySelector(".task-node")?.getAttribute("style"),
    ).toContain("#a1b2c3");
    // ステータスとブロックラベルは別の系統なので、ノードには両方が出る。
    expect(container.querySelector(".block-conflict")).toBeInTheDocument();
    // pull request 自身の異常は、その行の印として理由つきで出る。
    expect(
      screen.getByRole("button", {
        name: "Stale: this pull request may no longer match its state on GitHub.",
      }),
    ).toHaveClass("pr-flag", "is-stale");
    expect(container.querySelector(".pr-flag.is-sync-error")).toBeNull();
    const edgePorts = container.querySelectorAll(".task-edge-port");
    expect(edgePorts).toHaveLength(2);
    expect(edgePorts[0]).toHaveStyle({ top: "44px" });
    expect(edgePorts[1]).toHaveStyle({ top: "92px" });
    for (const port of edgePorts) {
      expect(port).toHaveClass("connectable");
      expect(port).toHaveClass("connectableend");
      expect(port).not.toHaveClass("connectablestart");
    }
    expect(
      screen.getByLabelText("Blocked task input (drop here)"),
    ).toHaveAttribute("title", "Blocked task input (drop here)");
    expect(
      screen.getByLabelText("Blocker output (drag from here)"),
    ).toHaveAttribute("title", "Blocker output (drag from here)");
    expect(screen.getByRole("link", { name: /acme\/api #42/ })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(screen.getByRole("link", { name: /Runbook/ })).toHaveAttribute(
      "target",
      "_blank",
    );
    fireEvent.click(screen.getByRole("button", { name: /Rollout plan/ }));
    expect(onPreview).toHaveBeenCalledWith(markdown);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Merge billing schema" }),
    );
    expect(onEdit).toHaveBeenCalledOnce();
    const addReference = screen.getByRole("button", {
      name: "Add reference to Merge billing schema",
    });
    expect(addReference).toHaveAttribute(
      "title",
      "Add reference to Merge billing schema",
    );
    fireEvent.click(addReference);
    expect(onAddReference).toHaveBeenCalledWith(addReference);

    rerender(
      <ReactFlowProvider>
        <TaskNode {...props} data={{ ...props.data, compact: true }} />
      </ReactFlowProvider>,
    );
    expect(screen.getByText("Merge billing schema")).toBeInTheDocument();
    expect(
      container.querySelector(".graph-group-row .status-badge"),
    ).toBeInTheDocument();
    const conflictIcon = screen.getByRole("img", { name: "conflict" });
    expect(conflictIcon).toHaveAttribute("title", "conflict");
    expect(conflictIcon.querySelector("svg")).toBeInTheDocument();
    expect(conflictIcon.textContent).toBe("");
    expect(container.querySelector(".block-ci-failed")).toBeNull();
    expect(container.querySelectorAll(".task-edge-port")).toHaveLength(0);
    expect(
      container.querySelector(".graph-group-row")?.getAttribute("style"),
    ).not.toContain("#a1b2c3");
    fireEvent.click(
      screen.getByRole("button", { name: "Merge billing schema" }),
    );
    expect(onEdit).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Carol")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy Task ID" }),
    ).not.toBeInTheDocument();
  });

  it("labels the inspector action as view-only for archived tasks", () => {
    const onEdit = vi.fn();
    const props = {
      id: "task",
      data: {
        title: "Archived task",
        color: "",
        assignee: "",
        state: TaskDisplayState.NOT_STARTED,
        dormant: false,
        blocked: false,
        blockLabels: [],
        hasImplementationPlan: false,
        stale: false,
        syncError: "",
        pullRequest: undefined,
        documents: [],
        readOnly: true,
        onEdit,
        onPreview: vi.fn(),
      },
      selected: false,
      isConnectable: false,
      zIndex: 0,
      dragging: false,
      draggable: false,
      selectable: true,
      deletable: false,
      type: "task",
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
    } as NodeProps<TaskFlowNode>;
    const { container } = render(
      <ReactFlowProvider>
        <TaskNode {...props} />
      </ReactFlowProvider>,
    );
    expect(screen.queryByText("Unassigned")).not.toBeInTheDocument();
    expect(container.querySelector(".node-assignee")).not.toBeInTheDocument();
    expect(
      container.querySelector(".node-add-reference"),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "View Archived task details" }),
    );
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it("stands in for hidden completed dependencies on each side", () => {
    const props = {
      id: "task",
      data: {
        title: "Ship API",
        color: "",
        assignee: "",
        state: TaskDisplayState.NOT_STARTED,
        dormant: false,
        blocked: false,
        blockLabels: [],
        hasImplementationPlan: false,
        ready: false,
        stale: false,
        syncError: "",
        pullRequest: undefined,
        documents: [],
        hiddenDependencies: {
          blockers: ["Migrate schema", "Design schema"],
          blocked: ["Announce"],
        },
        readOnly: true,
        onEdit: vi.fn(),
        onPreview: vi.fn(),
      },
      selected: false,
      isConnectable: false,
      zIndex: 0,
      dragging: false,
      draggable: false,
      selectable: true,
      deletable: false,
      type: "task",
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
    } as NodeProps<TaskFlowNode>;
    const { container } = render(
      <ReactFlowProvider>
        <TaskNode {...props} />
      </ReactFlowProvider>,
    );
    const blockers = screen.getByRole("img", {
      name: "Hidden blockers: Migrate schema, Design schema",
    });
    expect(blockers).toHaveClass("node-hidden-dependency-in");
    expect(blockers).toHaveAttribute(
      "title",
      "Hidden blockers: Migrate schema, Design schema",
    );
    expect(
      screen.getByRole("img", {
        name: "Hidden dependents: Announce",
      }),
    ).toHaveClass("node-hidden-dependency-out");
    expect(container.querySelectorAll(".node-hidden-dependency")).toHaveLength(
      2,
    );
  });

  it("leaves out the stub when nothing is hidden behind the task", () => {
    const props = {
      id: "task",
      data: {
        title: "Ship API",
        color: "",
        assignee: "",
        state: TaskDisplayState.NOT_STARTED,
        dormant: false,
        blocked: false,
        blockLabels: [],
        hasImplementationPlan: false,
        ready: false,
        stale: false,
        syncError: "",
        pullRequest: undefined,
        documents: [],
        hiddenDependencies: { blockers: [], blocked: [] },
        readOnly: true,
        onEdit: vi.fn(),
        onPreview: vi.fn(),
      },
      selected: false,
      isConnectable: false,
      zIndex: 0,
      dragging: false,
      draggable: false,
      selectable: true,
      deletable: false,
      type: "task",
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
    } as NodeProps<TaskFlowNode>;
    const { container } = render(
      <ReactFlowProvider>
        <TaskNode {...props} />
      </ReactFlowProvider>,
    );
    expect(
      container.querySelector(".node-hidden-dependency"),
    ).not.toBeInTheDocument();
  });

  it("sinks the surface of a task that waits on a blocker", () => {
    const props = {
      id: "task",
      data: {
        title: "Ship API",
        color: "",
        assignee: "",
        state: TaskDisplayState.IMPLEMENTED,
        dormant: true,
        blocked: true,
        blockLabels: [TaskBlockLabel.DEPENDENCY_UNRESOLVED],
        hasImplementationPlan: false,
        stale: false,
        syncError: "",
        pullRequest: undefined,
        documents: [],
        readOnly: true,
        onEdit: vi.fn(),
        onPreview: vi.fn(),
      },
      selected: false,
      isConnectable: false,
      zIndex: 0,
      dragging: false,
      draggable: false,
      selectable: true,
      deletable: false,
      type: "task",
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
    } as NodeProps<TaskFlowNode>;
    const { container } = render(
      <ReactFlowProvider>
        <TaskNode {...props} />
      </ReactFlowProvider>,
    );
    // 決着済みと違って作業は残っているので、沈んだ面に枠を残す印も付く。
    expect(container.querySelector(".task-node")).toHaveClass(
      "is-dormant",
      "is-dependency-blocked",
    );
  });
});
