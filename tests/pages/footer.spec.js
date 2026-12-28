import { test, expect } from "@playwright/test";

for (const [path, content] of [
  ["/", ".guide .card"],
  ["/items", "table"],
  ["/about", "h1"],
]) {
  test(`the footer of ${path} has the links, below the content`, async ({
    page,
  }) => {
    await page.goto(path);
    const links = page.locator("footer a");
    await expect(links).toHaveText([
      /^MapleLegends/,
      /^Forum thread/,
      /^Desktop client for Windows/,
      /^Source code/,
      "Feedback",
      "AI assistants",
      /^OwlRepo \d/,
    ]);
    const looks = await links.evaluateAll((all) =>
      all.map((link) => {
        const { color, lineHeight } = getComputedStyle(link);
        return `${color} ${lineHeight}`;
      }),
    );
    expect(new Set(looks).size).toBe(1);
    const x = async (element) => (await element.boundingBox()).x;
    for (const width of [390, 800, 1000, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const left = await x(page.locator(content).first());
      expect(Math.abs((await x(links.first())) - left)).toBeLessThan(1);
    }
  });
}
