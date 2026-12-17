import {expect, test} from "@playwright/test";

import {publishNew, publishVersion} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";

const page = (version: number): string => `<!doctype html><html lang="en"><body>
  <h1>Live plan v${version}</h1>
  ${Array.from({length: 8}, (_, index) => `<section id="part-${index + 1}" style="min-height: 700px">
    <h2>Part ${index + 1}</h2><p>Text ${index + 1} in v${version}</p>
  </section>`).join("")}
</body></html>`;

test.describe("Live Review link", () => {
  test("the artifact link opens live Review in Interact and follows new versions in place", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const first = await publishNew(fixture.server, fixture.installation, {
        accessSetting: "account_required",
        content: page(1),
        idempotencyKey: "live-review-flow-v1",
        name: "Live plan",
      });
      await localLogin(fixture);
      await fixture.page.goto(first.body.links.artifact);
      await expect(fixture.page).toHaveURL(/version=latest/u);
      await expect(fixture.page.getByRole("button", {name: /^Interact mode/u}).first())
        .toHaveAttribute("aria-pressed", "true");
      const shown = () => fixture.page
        .frameLocator(".as-live-swap__layer[data-state='shown'] .as-artifact-frame")
        .frameLocator("iframe");
      await expect(shown().getByRole("heading", {name: "Live plan v1"})).toBeVisible();
      await expect(fixture.page.locator(".as-live-chip")).toHaveText("Live · v1");
      await shown().locator("#part-5").scrollIntoViewIfNeeded();
      await expect.poll(() => shown().locator("body").evaluate(() => window.scrollY)).toBeGreaterThan(2000);
      const before = await shown().locator("body").evaluate(() => window.scrollY);

      const second = await publishVersion(fixture.server, fixture.installation, {
        artifactId: first.body.artifact.id,
        content: page(2),
        expectedCurrentVersionId: first.body.version.id,
        idempotencyKey: "live-review-flow-v2",
      });
      await expect(fixture.page.locator(".as-live-chip")).toHaveText("Live · v2", {timeout: 20_000});
      await expect(shown().getByText("Text 5 in v2")).toBeVisible();
      await expect.poll(() => shown().locator("body").evaluate(() => window.scrollY))
        .toBe(before);
      await expect(fixture.page).toHaveURL(/version=latest/u);

      await fixture.page.getByRole("button", {name: /^Annotate mode/u}).first().click();
      await shown().getByRole("heading", {name: "Part 5"}).click();
      await expect(fixture.page.getByRole("textbox", {name: "Comment on selection"})).toBeVisible();
      await publishVersion(fixture.server, fixture.installation, {
        artifactId: first.body.artifact.id,
        content: page(3),
        expectedCurrentVersionId: second.body.version.id,
        idempotencyKey: "live-review-flow-v3",
      });
      const ready = fixture.page.getByRole("button", {name: /v3 ready/u}).first();
      await expect(ready).toBeVisible({timeout: 20_000});
      await expect(shown().getByText("Text 5 in v2")).toBeVisible();
      await ready.click();
      await expect(fixture.page.locator(".as-live-chip")).toHaveText("Live · v3", {timeout: 15_000});
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("opening an older version leaves live mode and Back to live returns", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const first = await publishNew(fixture.server, fixture.installation, {
        accessSetting: "account_required",
        content: page(1),
        idempotencyKey: "live-history-flow-v1",
        name: "Live history",
      });
      const second = await publishVersion(fixture.server, fixture.installation, {
        artifactId: first.body.artifact.id,
        content: page(2),
        expectedCurrentVersionId: first.body.version.id,
        idempotencyKey: "live-history-flow-v2",
      });
      await localLogin(fixture);
      const live = new URL(second.body.links.review);
      live.searchParams.set("version", "latest");
      live.searchParams.delete("view");
      await fixture.page.goto(live.href);
      await expect(fixture.page.locator(".as-version-switch")).toContainText("Live");
      await fixture.page.getByRole("tab", {name: /History/u}).click();
      await fixture.page.locator(".as-version-list li").filter({hasText: "Version 1"})
        .getByRole("button", {name: /Version 1/u}).first().click();
      await expect(fixture.page).toHaveURL(new RegExp(`version=${first.body.version.id}`, "u"));
      await expect(fixture.page.locator(".as-version-switch")).toContainText("Past");
      await fixture.page.getByRole("button", {name: "Back to live"}).click();
      await expect(fixture.page).toHaveURL(/version=latest/u);
      await expect(fixture.page.locator(".as-version-switch")).toContainText("v2");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
