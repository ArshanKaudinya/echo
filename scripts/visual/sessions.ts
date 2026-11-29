import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const SESSIONS_FILE = path.resolve("scripts/visual/.sessions.json");

/** Each value is a `Cookie` request header for one signed-in visual account, e.g. `echo.session_token=…`. */
const SessionCookies = z.object({
  teacher: z.string().min(1),
  student: z.string().min(1),
  student2: z.string().min(1),
});
export type SessionCookies = z.infer<typeof SessionCookies>;

export async function readSessionCookies(): Promise<SessionCookies> {
  const text = await readFile(SESSIONS_FILE, "utf8").catch(() => {
    throw new Error(`${SESSIONS_FILE} is missing. Run scripts/visual/populate.ts first.`);
  });
  return SessionCookies.parse(JSON.parse(text));
}

export async function writeSessionCookies(cookies: SessionCookies): Promise<string> {
  await writeFile(SESSIONS_FILE, `${JSON.stringify(cookies, null, 2)}\n`, { mode: 0o600 });
  return SESSIONS_FILE;
}
