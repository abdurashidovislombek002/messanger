import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "password123";

interface TestUser {
  username: string;
  displayName: string;
  email: string;
}

async function register(page: Page, user: TestUser): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Create account", exact: true }).first().click();
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Display name (optional)").fill(user.displayName);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Password").press("Enter");
  await expect(page.getByRole("button", { name: /new message/i }).first()).toBeVisible();
}

test("two users exchange messages in realtime", async ({ browser }) => {
  const aliceUser: TestUser = {
    username: "alice_e2e",
    displayName: "Alice E2E",
    email: "alice_e2e@example.com"
  };
  const bobUser: TestUser = {
    username: "bob_e2e",
    displayName: "Bob E2E",
    email: "bob_e2e@example.com"
  };

  const aliceContext = await browser.newContext();
  const bobContext = await browser.newContext();
  const alice = await aliceContext.newPage();
  const bob = await bobContext.newPage();

  await register(alice, aliceUser);
  await register(bob, bobUser);

  await alice.getByRole("button", { name: /new message/i }).first().click();
  const dialog = alice.getByRole("dialog", { name: "New message" });
  await dialog.locator('input[placeholder^="Search people"]').fill(bobUser.username);
  await dialog.getByRole("button", { name: new RegExp(bobUser.displayName) }).click();

  const aliceMessage = "Hello Bob, this is Alice";
  await alice.locator("textarea").fill(aliceMessage);
  await alice.getByRole("button", { name: "Send message" }).click();
  await expect(alice.locator("main").getByText(aliceMessage, { exact: true })).toBeVisible();

  const bobConversation = bob.getByRole("button", { name: new RegExp(aliceUser.displayName) });
  await expect(bobConversation).toBeVisible();
  await bobConversation.click();
  await expect(bob.locator("main").getByText(aliceMessage, { exact: true })).toBeVisible();

  await expect(alice.locator("main").getByLabel("Read")).toBeVisible();

  const bobReply = "Hi Alice, got it";
  await bob.locator("textarea").fill(bobReply);
  await bob.getByRole("button", { name: "Send message" }).click();
  await expect(alice.locator("main").getByText(bobReply, { exact: true })).toBeVisible();

  await aliceContext.close();
  await bobContext.close();
});
