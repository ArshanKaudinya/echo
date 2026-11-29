import { mkdir } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser } from "playwright";
import { z } from "zod";
import { readSessionCookies } from "./sessions";
import { viewportForWidth } from "./viewports";

const Viewer = z.enum(["student", "student2", "teacher", "none"]);
export type Viewer = z.infer<typeof Viewer>;

export type Shot = {
  url: string;
  as: Viewer;
  width: number;
  out: string;
  fullPage?: boolean;
  waitFor?: string;
};

function parseCookieHeader(header: string, url: string) {
  return header.split("; ").map((pair) => {
    const separator = pair.indexOf("=");
    return { name: pair.slice(0, separator), value: pair.slice(separator + 1), url };
  });
}

export async function shoot(browser: Browser, shot: Shot): Promise<void> {
  const context = await browser.newContext({ viewport: viewportForWidth(shot.width) });
  try {
    if (shot.as !== "none") {
      const cookies = await readSessionCookies();
      await context.addCookies(parseCookieHeader(cookies[shot.as], new URL(shot.url).origin));
    }
    const page = await context.newPage();
    await page.goto(shot.url, { waitUntil: "load" });
    if (shot.waitFor) await page.waitForSelector(shot.waitFor);
    await page.evaluate("document.fonts.ready.then(() => undefined)");
    await mkdir(path.dirname(path.resolve(shot.out)), { recursive: true });
    await page.screenshot({ path: shot.out, fullPage: shot.fullPage ?? false });
  } finally {
    await context.close();
  }
}

function parseShot(): Shot {
  const { values } = parseArgs({
    options: {
      url: { type: "string" },
      as: { type: "string", default: "none" },
      width: { type: "string" },
      out: { type: "string" },
      "full-page": { type: "boolean", default: false },
      "wait-for": { type: "string" },
    },
  });
  const usage =
    'Usage: shoot.ts --url <url> --as teacher|student|student2|none --width <px> --out <file.png> [--full-page] [--wait-for "<css selector>"]';
  if (!values.url || !values.width || !values.out) throw new Error(usage);
  return {
    url: values.url,
    as: Viewer.parse(values.as),
    width: z.coerce.number().int().positive().parse(values.width),
    out: values.out,
    fullPage: values["full-page"],
    waitFor: values["wait-for"],
  };
}

async function main(): Promise<void> {
  const shot = parseShot();
  const browser = await chromium.launch();
  try {
    await shoot(browser, shot);
    console.log(`✓ ${path.resolve(shot.out)}`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  main().catch((error: unknown) => {
    console.error("✗", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
