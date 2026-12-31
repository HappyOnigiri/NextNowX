import { expect, test } from "@playwright/test";
import { e2eBaseURL, guardBrowserErrors, settleGraph } from "./helpers";

test.use({ baseURL: e2eBaseURL });

guardBrowserErrors();

// 検索は共有のデモグラフを読むだけなので、この spec は他と同じサーバーに対して
// 並列に実行する。
test("highlights matches in place and steps through them with Enter", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: /Delivery control showcase/ })
    .first()
    .click();
  const nodes = page.locator(".task-node");
  await expect(nodes).toHaveCount(16, { timeout: 25_000 });

  // ショートカットはツールバーのボタンと同じ検索窓を開く。
  await page.keyboard.press("ControlOrMeta+f");
  const field = page.getByRole("textbox", {
    name: "Search tasks on this graph",
  });
  await expect(field).toBeFocused();

  await settleGraph(page);
  const viewport = page.locator(".react-flow__viewport");
  const nodeStyles = () =>
    page
      .locator(".react-flow__node")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("style")),
      );
  const stylesBefore = await nodeStyles();
  const viewportBefore = await viewport.getAttribute("style");

  // 一致したタスクを強調するだけで、配置も画面の位置も変えない。
  await field.fill("storage");
  const matches = page.locator(".is-search-match");
  await expect(matches).toHaveCount(1);
  await expect(matches.first()).toContainText("Verify storage boundary");
  await expect(page.getByText("1 match", { exact: true })).toBeVisible();
  await settleGraph(page);
  await expect(nodes).toHaveCount(16);
  expect(await nodeStyles()).toEqual(stylesBefore);
  expect(await viewport.getAttribute("style")).toBe(viewportBefore);

  await page.keyboard.press("Enter");
  await expect(page.locator(".is-search-current")).toContainText(
    "Verify storage boundary",
  );
  await expect(page.getByText("1 of 1", { exact: true })).toBeVisible();
  await settleGraph(page);
  expect(await viewport.getAttribute("style")).not.toBe(viewportBefore);
  // 移動した先のカードはキャンバスの中央に来る。
  const stage = await page.locator(".graph-stage").boundingBox();
  const card = await page.locator(".is-search-current").boundingBox();
  if (!stage || !card) throw new Error("graph geometry missing");
  expect(
    Math.abs(card.x + card.width / 2 - (stage.x + stage.width / 2)),
  ).toBeLessThan(2);
  expect(
    Math.abs(card.y + card.height / 2 - (stage.y + stage.height / 2)),
  ).toBeLessThan(2);

  // 移動の途中で次を求め続けても、画面の倍率は変わらない。
  await field.fill("t");
  await expect(matches).toHaveCount(16);
  const zoom = () =>
    viewport.evaluate((element) => new DOMMatrix(element.style.transform).a);
  const zoomBefore = await zoom();
  for (let step = 0; step < 8; step += 1)
    await page.keyboard.press("Enter", { delay: 60 });
  await expect(page.getByText("8 of 16", { exact: true })).toBeVisible();
  await settleGraph(page);
  expect(await zoom()).toBeCloseTo(zoomBefore, 5);

  // 一致が無くてもグラフは残り、件数欄だけがそれを伝える。
  await field.fill("no such task");
  await expect(matches).toHaveCount(0);
  await expect(page.getByText("0 matches", { exact: true })).toBeVisible();
  await expect(nodes).toHaveCount(16);

  await page.keyboard.press("Escape");
  await expect(field).toBeHidden();
  await expect(nodes).toHaveCount(16);
  await expect(
    page.getByRole("button", { name: "Search tasks" }),
  ).toBeFocused();
});
