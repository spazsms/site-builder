import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { buildGatePage } from "./gate-page.ts";
import { serve } from "./serve.ts";
import { checkExport } from "./size-check.ts";
import { test, watchCsp } from "./site.ts";
import { ON_SUPABASE, resetSupabase } from "./supabase.ts";
import path from "node:path";
import { PageSchema, ThemeSchema } from "../packages/schema/src/index.ts";
import { seoHints, siteHints, siteSchema, themeHints } from "../apps/studio/app/lib/site-hints.ts";
import { describeSchema } from "../packages/editor-kit/src/fields/describe.ts";
import { blockSchema, describeBlock, describeEntry, setNode, type Assets } from "./gate.ts";
import {
  addSection,
  sectionBlank,
  canvasDraft,
  preview,
  readDraft,
  resetDraft,
  saveBadge,
  SHOTS,
  starter,
} from "./studio.ts";

/**
 * The Phase 2 exit gate: starting from templates/blank.json, rebuild templates/demo.json in the
 * studio with nothing but the studio's own controls (no code edits, no document edits), then compare.
 * `E2E_TEMPLATE=<id>` rebuilds another starter instead (phase 5 did this once for `reveal`).
 * Every asset the template lists is uploaded from apps/site/public, so the files must be there.
 */
const TEMPLATE = process.env.E2E_TEMPLATE ?? "demo";
const source = starter(TEMPLATE);

interface Section {
  id: string;
  type: string;
  props: Record<string, unknown>;
}
interface Doc {
  site: { name: string };
  theme: object;
  pages: {
    id: string;
    path: string;
    seo: { title: string; description: string };
    sections: Section[];
  }[];
  assets: Record<
    string,
    {
      kind: string;
      url: string;
      poster?: string;
      bytes: number;
      originalBytes: number;
      license?: string;
    }
  >;
}

const ASSETS = path.resolve(import.meta.dirname, "../apps/site/public/assets");
const UPLOADS = path.resolve(import.meta.dirname, "../apps/site/public/uploads");
const inspector = (page: Page) => page.locator('aside[aria-label="Section settings"]');

/** A document reduced to what the studio can author, so a rebuilt one can be compared with the demo. */
async function comparable(doc: Doc) {
  const pages = [];
  for (const page of doc.pages) {
    const sections = [];
    for (const section of page.sections) {
      const parsed = (await blockSchema(section.type)).parse(section.props) as Record<
        string,
        unknown
      >;
      const model = parsed["model"] as { assetId: string } | undefined;
      // Ids are the studio's own; what matters is which kind of file a section points at.
      if (model) model.assetId = `<${doc.assets[model.assetId]?.kind}>`;
      // A layer is compared by the file it points at, without the random prefix an upload gets.
      for (const layer of (parsed["layers"] ?? []) as { assetId: string }[]) {
        const url = doc.assets[layer.assetId]?.url ?? "";
        layer.assetId = url
          .split("/")
          .pop()!
          .replace(/^[0-9a-f]{8}-/, "");
      }
      sections.push({ type: section.type, props: parsed });
    }
    pages.push({ path: page.path, seo: page.seo, sections });
  }
  return {
    siteName: doc.site.name,
    theme: doc.theme,
    pages,
    models: Object.values(doc.assets)
      .filter((asset) => asset.kind === "model")
      // Sizes are not compared: the pipeline compresses an upload again, so `bytes` differs from
      // the demo's. The test checks what was uploaded (`originalBytes`) separately.
      .map(({ kind, poster, license }) => ({ kind, poster: !!poster, license })),
    // Uploaded SVGs are rewritten by the sanitiser, so their bytes differ from the demo's files.
    images: Object.values(doc.assets).filter((asset) => asset.kind === "image").length,
  };
}

async function loaded(page: Page, type: string) {
  const scene = preview(page).locator(`[data-section-id^="${type.replace(".", "-")}-"]`);
  await scene.scrollIntoViewIfNeeded();
  await preview(page).locator("canvas").waitFor();
  await preview(page)
    .locator(`[data-section-id^="${type.replace(".", "-")}-"] > div > img`)
    .waitFor({ state: "detached" });
}

async function fillEntries(page: Page, section: Section, assets: Assets) {
  const list = {
    "scene.orbit": "stations",
    "scene.journey": "milestones",
    "scene.reveal": "sections",
  }[section.type]!;
  const entries = section.props[list] as Record<string, unknown>[];
  const node = describeEntry(section.type);
  for (const [index, entry] of entries.entries()) {
    if (section.type === "scene.orbit") {
      await page.getByRole("button", { name: "Add viewpoint" }).click();
    } else if (section.type === "scene.journey") {
      // The first goes at the start; later ones go halfway to the end and `at` is typed below.
      await page.getByRole("button", { name: "Add milestone" }).click();
    } else {
      await inspector(page).getByRole("button", { name: "Add section", exact: true }).click();
    }
    const noun = {
      "scene.orbit": "Viewpoint",
      "scene.journey": "Milestone",
      "scene.reveal": "Section",
    }[section.type];
    const card = page.getByRole("region", { name: `${noun} ${index + 1}`, exact: true });
    await expect(card).toBeVisible();
    await setNode(page, card, node, entry, [], assets);
  }
}

test(`rebuilds ${TEMPLATE} from a blank draft with the studio alone`, async ({ page, request }) => {
  test.slow();
  test.setTimeout(900_000);
  mkdirSync(SHOTS, { recursive: true });
  // The studio only adds canvas pages, so the template's other section pages start out empty.
  const extra = (source as unknown as Doc).pages.slice(1).map(({ id, path, seo }) => ({
    id,
    path,
    seo: { title: seo.title, description: "" },
    sections: [],
  }));
  await resetDraft(request, {
    ...sectionBlank,
    pages: [...sectionBlank.pages, ...extra],
  });
  await page.goto("/");

  // Files first: each model with its poster and licence, then the images. Models go first so the
  // media list reads as it always did.
  await page.getByRole("button", { name: "Media" }).click();
  const dialog = page.getByRole("dialog");
  const assets: Assets = {};
  const listed = Object.entries((source as unknown as Doc).assets).sort(
    ([, a], [, b]) => Number(b.kind === "model") - Number(a.kind === "model"),
  );
  for (const [id, asset] of listed) {
    const file = path.basename(asset.url);
    const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await dialog.getByLabel("Upload file").setInputFiles(path.join(ASSETS, file));
    await expect(dialog.getByText(file)).toBeVisible();
    if (asset.kind === "model") {
      // The poster button opens the file chooser, as a click does.
      const chooser = page.waitForEvent("filechooser");
      await dialog.getByRole("button", { name: new RegExp(`poster for .*${escaped}$`) }).click();
      await (await chooser).setFiles(path.join(ASSETS, path.basename(asset.poster!)));
      await expect(dialog.getByText("poster set")).toBeVisible();
      await dialog.getByLabel(new RegExp(`^Licence for .*${escaped}$`)).fill(asset.license!);
    }
    assets[id] = new RegExp(`^Use .*${escaped}$`);
  }
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The site name, from the same panel as the theme.
  await setNode(
    page,
    page,
    describeSchema(siteSchema, siteHints),
    (source as unknown as Doc).site,
    [],
    assets,
  );

  // The theme and each page's search fields, from the panel that shows with nothing selected.
  const theme = describeSchema(ThemeSchema, themeHints);
  const seo = describeSchema(PageSchema.shape.seo, seoHints);
  await setNode(page, page, theme, (source as unknown as Doc).theme, [], assets);

  const rebuilt = source as unknown as Doc;
  for (const [pageIndex, source] of rebuilt.pages.entries()) {
    if (pageIndex > 0) {
      await page.getByRole("button", { name: new RegExp(`^${source.seo.title} /`) }).click();
    }
    await setNode(page, page, seo, source.seo, [], assets);

    for (const section of source.sections) {
      await addSection(page, section.type);
      await expect(inspector(page)).toBeVisible();
      const scene = section.type.startsWith("scene.");
      await setNode(
        page,
        inspector(page),
        await describeBlock(section.type),
        section.props,
        [],
        assets,
      );
      if (scene) {
        // A scene with no viewpoints draws nothing, so the first viewpoint cannot wait for it.
        // The camera numbers are typed over whatever the capture gave, so a missed capture is fine.
        const orbitable = section.type !== "scene.reveal";
        if (section.type === "scene.journey") await loaded(page, section.type).catch(() => {});
        if (orbitable) await page.getByRole("button", { name: "Orbit mode" }).click();
        await fillEntries(page, section, assets);
        if (orbitable) await page.getByRole("button", { name: "Orbit mode" }).click();
      }
    }
  }

  await expect(saveBadge(page)).toHaveText("Draft saved", { timeout: 20_000 });
  const saved = (await readDraft(request)) as Doc;
  expect(await comparable(saved)).toEqual(await comparable(rebuilt));
  // The studio uploaded the template's model; the pipeline kept it a GLB of about the same size.
  const uploadedModel = Object.values(saved.assets).find((asset) => asset.kind === "model")!;
  const demoModel = Object.values(rebuilt.assets).find((asset) => asset.kind === "model")!;
  expect(uploadedModel.originalBytes).toBe(demoModel.bytes);
  // The templates ship the pipeline's own output, and running it again can add a little (the
  // reveal's model grew 5%), so allow 10% rather than "no larger".
  expect(uploadedModel.bytes).toBeLessThanOrEqual(uploadedModel.originalBytes * 1.1);

  // Renders: the preview shows the same words, section by section, as the demo does. Reduced
  // motion first, so counters and split text show their final text.
  await page.getByRole("button", { name: "Reduced motion" }).click();
  const home = new RegExp(`^${rebuilt.pages[0]!.seo.title} /`);
  const words = async () => {
    await page.getByRole("button", { name: home }).click();
    // Settles the preview after the page change, so every section is drawn.
    await page.waitForTimeout(1500);
    return preview(page)
      .locator("[data-section-id]")
      .evaluateAll((els) =>
        els.map((el) => ({
          id: el.getAttribute("data-section-id")!,
          text: (el as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
        })),
      );
  };
  const rebuiltWords = (await words()).map((w) => w.text);
  await page.screenshot({ path: `${SHOTS}/gate-rebuilt.png` });

  await resetDraft(request, source);
  await page.reload();
  await page.getByRole("button", { name: "Reduced motion" }).click();
  const demoWords = (await words()).map((w) => w.text);
  await page.screenshot({ path: `${SHOTS}/gate-demo.png` });
  expect(rebuiltWords).toEqual(demoWords);

  for (const file of Object.values(saved.assets).map((asset) => asset.url)) {
    if (file.startsWith("/uploads/"))
      rmSync(path.join(UPLOADS, path.basename(file)), { force: true });
  }
});

/**
 * The v2 exit gate: from an empty canvas page, build a headline, an image, a spinning 3D product and
 * a sign-up form in a modal that a button opens; publish, export, and hold the export to the quality
 * bar. On Supabase the visitor's sign-up also reaches the studio.
 */
test("builds, publishes and exports the v2 exit gate's canvas page", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(480_000);
  rmSync(UPLOADS, { recursive: true, force: true });
  if (ON_SUPABASE) await resetSupabase();
  await resetDraft(request, canvasDraft());
  await buildGatePage(page);

  // Every asset needs its licence (the quality bar).
  await page.getByRole("button", { name: /site menu/ }).click();
  await page.getByRole("button", { name: "Media", exact: true }).click();
  const licences = page
    .getByRole("dialog", { name: "Media library" })
    .getByRole("textbox", { name: /^Licence for/ });
  await expect(licences.first()).toBeVisible();
  for (const field of await licences.all()) await field.fill("CC0");
  await page.keyboard.press("Escape");
  await expect(saveBadge(page)).toHaveText("Draft saved", { timeout: 15_000 });

  await page.getByRole("button", { name: "Publish" }).click();
  const publish = page.getByRole("dialog", { name: "Publish" });
  await publish.getByRole("button", { name: "Publish" }).click();
  await expect(publish).toBeHidden();

  const out = path.resolve(import.meta.dirname, "results/gate-export");
  const data = path.resolve(import.meta.dirname, "results/studio-data");
  const run = spawnSync(
    "npm",
    [
      "run",
      "export",
      "--",
      `--adapter=${ON_SUPABASE ? "supabase" : "json-file"}`,
      "--site=site_blank",
      `--out=${out}`,
      ...(ON_SUPABASE ? [] : [`--data=${data}`]),
    ],
    { cwd: path.resolve(import.meta.dirname, ".."), encoding: "utf8" },
  );
  expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0);
  const published = (await readDraft(request)) as Parameters<typeof checkExport>[1];
  expect((await checkExport(out, published)).problems).toEqual([]);

  const server = serve(3201, out);
  try {
    for (const width of [1440, 744, 390]) {
      const visitor = await browser.newContext({ viewport: { width, height: 900 } });
      const site = await visitor.newPage();
      const violations = await watchCsp(site);
      await site.goto("http://127.0.0.1:3201/");
      // A text added by hand is a paragraph, not a heading: the page's own `h1` is its search title.
      await expect(site.getByText("Small enough to lose.")).toBeVisible();
      await site.waitForLoadState("networkidle");
      expect((await new AxeBuilder({ page: site }).analyze()).violations).toEqual([]);
      await site.screenshot({ path: `${SHOTS}/gate-v2-${width}.png`, fullPage: true });
      await site.getByRole("button", { name: "Button" }).click();
      const modal = site.getByRole("dialog", { name: "Modal 1" });
      await expect(modal).toBeVisible();
      await expect(modal.getByLabel(/^Email/)).toBeVisible();
      if (ON_SUPABASE && width === 390) {
        await modal.getByLabel(/^Email/).fill("gate-v2@example.com");
        await modal.getByRole("button", { name: "Button" }).click();
        await expect(modal.getByRole("status")).toContainText("Thanks");
      }
      expect(violations).toEqual([]);
      await visitor.close();
    }
  } finally {
    server.close();
    rmSync(out, { recursive: true, force: true });
  }
  if (ON_SUPABASE) {
    await page.getByRole("button", { name: /site menu/ }).click();
    await page.getByRole("button", { name: "Form submissions" }).click();
    await expect(page.getByRole("dialog", { name: "Submissions" })).toContainText(
      "gate-v2@example.com",
    );
    await resetSupabase();
  }
});
