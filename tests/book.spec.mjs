import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";
import { owner } from "./db.mjs";

test("signed-out visitors cannot open a print job", async ({ page }) => {
  await page.goto("/print?job=messages");
  await expect(page).toHaveURL(/\/login/);
});
test.describe("address book", () => {
  test.beforeEach(async ({ page, context, baseURL }) => {
    const encode = (obj) =>
      Buffer.from(JSON.stringify(obj)).toString("base64url");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const user = {
      id: owner,
      email: "owner@example.org",
      aud: "authenticated",
    };
    const session = {
      user,
      expires_at: exp,
      refresh_token: "local",
      access_token: [
        encode({ alg: "HS256", typ: "JWT" }),
        encode({ sub: owner, email: user.email, exp }),
        encode("fixture"),
      ].join("."),
    };
    await context.addCookies([
      {
        url: baseURL,
        name: "sb-127-auth-token",
        value: "base64-" + encode(session),
      },
    ]);
    await page.goto("/people");
    await expect(page.getByLabel("Select Ana")).toBeVisible();
  });
  test("search, group switching, clear filters and reload preserve explicit picks", async ({
    page,
  }) => {
    const ana = page.getByLabel("Select Ana"),
      ben = page.getByLabel("Select Ben"),
      group = page.getByRole("combobox", { name: "Group", exact: true });
    await ana.check();
    await group.selectOption({ label: "Family (1)" });
    await expect(ana).toHaveCount(0);
    await ben.check();
    await expect(page.getByText(/2 selected/)).toBeVisible();
    await group.selectOption({ label: "All groups" });
    await expect(ana).toBeChecked();
    await page.getByRole("searchbox").fill("ana");
    await expect(ben).toHaveCount(0);
    await expect(ana).toBeChecked();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(ben).toBeChecked();
    await page.reload();
    await expect(ana).toBeChecked();
    await expect(ben).toBeChecked();
    await page.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(ana).not.toBeChecked();
  });
  test("a page toggle leaves hidden picks alone", async ({ page }) => {
    await page.getByLabel("Select Ana").check();
    await page.getByRole("searchbox").fill("ben");
    await expect(page.getByLabel("Select Ana")).toHaveCount(0);
    const header = page.getByLabel("Select everyone on this page");
    await expect(header).not.toBeChecked();
    await header.check();
    await expect(page.getByText(/2 selected/)).toBeVisible();
    await header.uncheck();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByLabel("Select Ana")).toBeChecked();
    await expect(page.getByLabel("Select Ben")).not.toBeChecked();
  });
  test("selection stays within the selected year", async ({ page }) => {
    await page.getByLabel("Select Ben").check();
    const year = page.getByLabel("Year", { exact: true });
    await year.selectOption({ index: 1 });
    await expect(page.getByLabel("Select Ben")).not.toBeChecked();
    await year.selectOption({ index: 0 });
    await expect(page.getByLabel("Select Ben")).toBeChecked();
  });
  test("envelope preview does not print the card message", async ({ page }) => {
    await page.getByLabel("Select Ben").check();
    await page.getByRole("button", { name: "Print envelopes" }).click();
    await expect(page.locator(".envelope").first()).toContainText("Ben");
    await expect(page.locator(".envelope").first()).not.toContainText(
      "Hi Ben!",
    );
  });
  test("message print job excludes blank cards, addresses and notes", async ({
    page,
  }) => {
    await page.getByLabel("Select everyone on this page").check();
    await page.getByRole("button", { name: "Print messages" }).click();
    await expect(page.locator("article")).toHaveCount(2);
    await page.emulateMedia({ media: "print" });
    await expect(page.getByText("Hi Ana!")).toBeVisible();
    await expect(page.getByText("Hi Ben!")).toBeVisible();
    await expect(page.locator("article h2").first()).toBeHidden();
    // Next can retain hidden routes. Check the actual print output page by page.
    const pdf = await page.pdf({ format: "Letter" });
    const text = execFileSync("pdftotext", ["-", "-"], {
      input: pdf,
      encoding: "utf8",
    });
    expect(text.split("\f").map((page) => page.trim())).toEqual([
      "Hi Ana!",
      "Hi Ben!",
      "",
    ]);
  });
  test("empty message jobs do not send blank pages", async ({ page }) => {
    await page.getByLabel("Select Cam").check();
    await page.getByRole("button", { name: "Print messages" }).click();
    await expect(
      page.getByRole("button", { name: "Print messages" }),
    ).toBeDisabled();
  });
  test("signed toggle is independent and survives reload", async ({ page }) => {
    const signed = page
      .getByRole("row")
      .filter({ hasText: "Ana" })
      .getByRole("button", { name: "Signed", exact: true });
    await signed.click();
    await expect(page.getByText(/1 signed/)).toBeVisible();
    await page.reload();
    await expect(signed).toHaveAttribute("aria-pressed", "true");
  });
  test("new signer and multiline message persist on a card", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Cam", exact: true }).click();
    const choices = page.getByRole("group", { name: /Who signs/ });
    await choices.getByRole("button", { name: "Lucas" }).click();
    await expect(page.getByLabel("Signer name")).toHaveValue("Lucas");
    await choices.getByRole("button", { name: "Mikaela" }).click();
    await expect(page.getByLabel("Signer name")).toHaveValue("Mikaela");
    await page.getByLabel("Signer name").fill("Rebeca");
    await page.getByLabel(/Card message/).fill("Dear Cam,\nHappy holidays!");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Signer · Rebeca")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Cam", exact: true }).click();
    await expect(page.getByLabel(/Card message/)).toHaveValue(
      "Dear Cam,\nHappy holidays!",
    );
    await expect(
      choices.getByRole("button", { name: "Rebeca" }),
    ).toHaveAttribute("aria-pressed", "true");
  });
  test("selects saved messages and composes in order without changing the signer", async ({
    page,
  }) => {
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.getByRole("button", { name: /Select with messages/ }).click();
    await expect(page.getByLabel("Select Ana")).toBeChecked();
    await expect(page.getByLabel("Select Ben")).toBeChecked();
    await button("Compose").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Signer · Lucas")).toBeVisible();
    await dialog
      .getByLabel("Message for Ana")
      .fill("Dear Ana,\n\nAll the best!");
    await button("Save & next").click();
    await expect(dialog.getByLabel("Message for Ben")).toHaveValue("Hi Ben!");
    await button("Done").click();
    await button("Edit message for Ana").click();
    await expect(dialog.getByLabel("Message for Ana")).toHaveValue(
      "Dear Ana,\n\nAll the best!",
    );
    await expect(dialog.getByText("Signer · Lucas")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await button("Remove message").click();
    await expect(dialog.getByText("No message yet")).toBeVisible();
    await button("Done").click();
    await page.getByLabel("Message status").selectOption("missing");
    await expect(button("Write message for Ana")).toBeVisible();
    await expect(page.getByLabel("Select Ben")).toHaveCount(0);
  });
});
