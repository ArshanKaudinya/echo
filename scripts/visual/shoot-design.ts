import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium, type BrowserContext, type Page } from "playwright";
import { DESIGN_VIEWPORTS, type Viewport } from "./viewports";

const LAYOUT_SETTLE_MS = 1_500;
const REJECT_CLAUDE_COMPLETE = `window.claude = { complete: () => Promise.reject(new Error("offline reference shot")) };`;

type DesignState = {
  slug: string;
  params: string;
  widths?: readonly number[];
  reach?: (page: Page) => Promise<void>;
};

const STATES: readonly DesignState[] = [
  { slug: "tab-lectures", params: "tab=lectures" },
  { slug: "tab-lectures_menu-subject", params: "tab=lectures&menu=subject" },
  { slug: "open-l1", params: "open=l1" },
  { slug: "open-l1_focus-9", params: "open=l1&focus=9" },
  { slug: "open-l1_doubt-d1", params: "open=l1&doubt=d1" },
  { slug: "open-l1_list-1", params: "open=l1&list=1" },
  { slug: "open-l1_peek-0", params: "open=l1&peek=0" },
  { slug: "tab-doubts", params: "tab=doubts" },
  { slug: "tab-settings", params: "tab=settings" },
  { slug: "role-teacher", params: "role=teacher" },
  { slug: "role-teacher_menu-cls", params: "role=teacher&menu=cls" },
  { slug: "role-teacher_menu-tlec", params: "role=teacher&menu=tlec", widths: [375] },
  {
    slug: "role-teacher_view-transcript",
    params: "role=teacher",
    reach: (page) => page.getByRole("button", { name: "Transcript", exact: true }).click(),
  },
  { slug: "role-teacher_ttab-record", params: "role=teacher&ttab=record" },
  { slug: "role-teacher_ttab-record_menu-cls", params: "role=teacher&ttab=record&menu=cls" },
];

const { values } = parseArgs({
  options: {
    design: { type: "string", default: "../docs/design_handoff_lecture_replay/Lecture Replay.dc.html" },
    out: { type: "string", default: "../docs/design-ref" },
  },
});
const designUrl = pathToFileURL(path.resolve(values.design)).href;
const outDir = path.resolve(values.out);

async function settle(page: Page): Promise<void> {
  await page.evaluate("document.fonts.ready.then(() => undefined)");
  await page.waitForTimeout(LAYOUT_SETTLE_MS);
}

async function shootState(context: BrowserContext, viewport: Viewport, state: DesignState): Promise<string> {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${designUrl}#${state.params}`, { waitUntil: "networkidle" });
    await page.waitForFunction("document.body.innerText.trim().length > 0");
    await settle(page);
    if (state.reach) {
      await state.reach(page);
      await settle(page);
    }
    if (errors.length > 0) throw new Error(`${state.slug}@${viewport.width}: ${errors.join("; ")}`);
    const file = path.join(outDir, `${state.slug}@${viewport.width}.png`);
    await page.screenshot({ path: file });
    return file;
  } finally {
    await page.close();
  }
}

async function shootViewport(context: BrowserContext, viewport: Viewport): Promise<void> {
  for (const state of STATES) {
    if (state.widths && !state.widths.includes(viewport.width)) continue;
    console.log(`✓ ${await shootState(context, viewport, state)}`);
  }
}

async function main(): Promise<void> {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  try {
    await Promise.all(
      DESIGN_VIEWPORTS.map(async (viewport) => {
        const context = await browser.newContext({ viewport });
        await context.addInitScript({ content: REJECT_CLAUDE_COMPLETE });
        await shootViewport(context, viewport);
        await context.close();
      }),
    );
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
