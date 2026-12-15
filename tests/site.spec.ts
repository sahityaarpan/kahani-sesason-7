import { test, expect, type Page } from "@playwright/test";
async function screenshot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "docs/screens/" + name + ".png",
    fullPage: true,
  });
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => console.log(err.message));
  page.setDefaultTimeout(6000);
  await page.route("https://challenges.cloudflare.com/**", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: 'window.turnstile={render(el,o){o.callback("synthetic");return "id"},remove(){}}',
    }),
  );
});
test("poster, mobile, Hindi default, routes and annual Sunday calendar", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator(".art img")).toBeVisible();
  expect(
    await page
      .locator(".art img")
      .evaluate((el: HTMLImageElement) => el.naturalWidth),
  ).toBeGreaterThan(0);
  await screenshot(page, "desktop");
  await page.setViewportSize({ width: 375, height: 812 });
  await screenshot(page, "mobile");
  await page.goto("./#anchor");
  await page.reload();
  await expect(page.locator(".calendar-month")).toHaveCount(12);
  await expect(page.locator(".sunday-dates button")).toHaveCount(52);
  await screenshot(page, "calendar");
  await page.getByText("English").click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "January" })).toBeVisible();
  const lastSunday = page.getByRole("button", {
    name: /^Sunday, 26 December 2027/,
  });
  await lastSunday.click();
  await expect(lastSunday).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Continue" })).toBeInViewport();
  const dates = await page
    .locator(".sunday-dates button")
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label")),
    );
  expect(dates.every((date) => date?.startsWith("Sunday,"))).toBe(true);
  await page.goto("./#privacy");
  await expect(page.locator("h1")).toHaveText("Privacy Policy");
});
test("a newly unavailable date preserves form input", async ({ page }) => {
  await page.goto("./#anchor");
  await page.getByText("English").click();
  await page.locator(".sunday-dates .available").nth(2).click();
  await page.getByText("Continue").click();
  await page.locator("[autocomplete=name]").fill("Test Reader");
  await page.route("**/api/availability*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.slots[2].status = "blocked";
    await route.fulfill({ response, json });
  });
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".sunday-dates .blocked")).toBeDisabled();
  await page.locator(".sunday-dates .available").first().click();
  await page.getByText("Continue").click();
  await expect(page.locator("[autocomplete=name]")).toHaveValue("Test Reader");
});
for (const [i, role] of ["storyteller", "anchor"].entries())
  test(role + " confirmation and downloads", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("./#" + role);
    await page.getByText("English").click();
    await page.locator(".sunday-dates .available").first().click();
    await page.getByText("Continue").click();

    const country = page.getByRole("combobox", { name: "Country Code" });
    await expect(country).toHaveValue("India +91");
    await country.fill("+971");
    await expect(page.getByRole("option")).toHaveText(
      "United Arab Emirates +971",
    );
    await country.press("ArrowDown");
    await country.press("Enter");
    await expect(country).toHaveValue("United Arab Emirates +971");
    await expect(page.getByRole("listbox")).toBeHidden();

    await page.locator("[autocomplete=name]").fill("अनु शर्मा");
    await page.locator("[type=checkbox]").first().check();
    const phone = page.getByLabel("Mobile Number");
    const email = page.getByLabel("Email Address");
    await phone.fill("050123456");
    await email.fill("participant@");
    await expect(phone).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByText("Check your mobile number and country."),
    ).toBeVisible();
    await email.blur();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await page.locator("form button").click();
    await expect(
      page.getByRole("button", { name: "Confirm Registration" }),
    ).toHaveCount(0);
    await email.fill(role + "@example.com");
    await page.locator("form button").click();
    await expect(
      page.getByRole("button", { name: "Confirm Registration" }),
    ).toHaveCount(0);
    await page.getByText("हिन्दी").click();
    await expect(page.locator("[autocomplete=name]")).toHaveValue("अनु शर्मा");
    await page.locator("[type=tel]").fill("+91 98765432" + (10 + i));
    await expect(page.getByRole("combobox")).toHaveValue(/\+91$/);
    await page.locator("form button").click();
    await page.getByText("English").click();
    await expect(page.getByText("Confirm Registration")).toBeEnabled();
    if (!i) {
      await screenshot(page, "review");
      await page.route(
        "**/api/register",
        async (route) => {
          await route.fetch();
          await route.abort();
        },
        { times: 1 },
      );
      await page.getByText("Confirm Registration").click();
      await expect(page.locator("[role=alert]")).toContainText("retry");
    }
    await page.getByText("Confirm Registration").click();
    await expect(page.locator("article")).toContainText("KATHA27");
    await page.getByText("हिन्दी").click();
    await expect(page.locator("article")).toContainText("बधाई");
    for (const index of [0, 3]) {
      const download = page.waitForEvent("download");
      await page.locator(".actions button").nth(index).click();
      expect((await download).suggestedFilename()).toMatch(/png|ics/);
    }
    await page.reload();
    await expect(page.locator(".sunday-dates .booked")).toBeDisabled();
  });

test("another browser sees a held slot as unavailable and can select it after release", async ({
  page,
  browser,
}) => {
  await page.goto("./#anchor");
  await page.getByText("English").click();
  const chosen = page.locator(".sunday-dates .available").last();
  const date = (await chosen.getAttribute("aria-label"))!.split(" · ")[0];
  await chosen.click();
  await page.getByText("Continue").click();
  await expect(page.getByText(/Time left to confirm:/)).toBeVisible();
  const other = await browser.newPage();
  try {
    await other.goto(new URL("#anchor", page.url()).href);
    await other.getByText("English").click();
    await expect(
      other.getByRole("button", { name: date + " · On hold", exact: true }),
    ).toBeDisabled();
    const released = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/hold/release") && response.ok(),
    );
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await released;
    await other.reload();
    await expect(
      other.getByRole("button", { name: date + " · Available", exact: true }),
    ).toBeEnabled();
  } finally {
    await other.close();
  }
});

test("an expired hold returns to the calendar and preserves entered details", async ({
  page,
}) => {
  await page.goto("./#storyteller");
  await page.getByText("English").click();
  await page.route(
    "**/api/hold",
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), remainingSeconds: 1.5 },
      });
    },
    { times: 1 },
  );
  await page.locator(".sunday-dates .available").last().click();
  await page.getByText("Continue").click();
  await page.getByLabel("Full Name").fill("Test Storyteller");
  await expect(page.getByRole("alert")).toContainText("Your hold expired.");
  await page.locator(".sunday-dates .available").last().click();
  await page.getByText("Continue").click();
  await expect(page.getByLabel("Full Name")).toHaveValue("Test Storyteller");
  await page.getByRole("button", { name: "Back", exact: true }).click();
});