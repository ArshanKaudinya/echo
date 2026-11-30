import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { authAccounts, users } from "@/db/schema";
import { getAuth } from "./auth";

vi.mock("server-only", () => ({}));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("Better Auth against a real database", () => {
  const emails: string[] = [];

  function uniqueEmail(name: string): string {
    const email = `${name}-${crypto.randomUUID()}@example.com`;
    emails.push(email);
    return email;
  }

  async function signUp(body: Record<string, unknown>): Promise<Response> {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl!);
    return getAuth().handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
        },
        body: JSON.stringify(body),
      }),
    );
  }

  afterAll(async () => {
    if (emails.length > 0) await getDb().delete(users).where(inArray(users.email, emails));
    await getPool().end();
  });

  it("creates a student with a hashed password, the chosen language and a session cookie", async () => {
    const email = uniqueEmail("riya");

    const response = await signUp({ name: "Riya", email, password: "correct horse", role: "student", appLanguage: "hi" });

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("echo.session_token=");
    const [user] = await getDb().select().from(users).where(eq(users.email, email));
    expect(user).toMatchObject({ name: "Riya", role: "student", appLanguage: "hi" });
    const [account] = await getDb().select().from(authAccounts).where(eq(authAccounts.userId, user!.id));
    expect(account?.providerId).toBe("credential");
    expect(account?.password).not.toContain("correct horse");
  });

  it("keeps English for a teacher", async () => {
    const email = uniqueEmail("verma");

    await signUp({ name: "Ms Verma", email, password: "correct horse", role: "teacher", appLanguage: "hi" });

    const [user] = await getDb().select().from(users).where(eq(users.email, email));
    expect(user).toMatchObject({ role: "teacher", appLanguage: "en" });
  });

  it("refuses a sign-up without a real role and creates no account", async () => {
    const parentEmail = uniqueEmail("parent");
    const noRoleEmail = uniqueEmail("norole");

    const parent = await signUp({ name: "Parent", email: parentEmail, password: "correct horse", role: "parent" });
    const noRole = await signUp({ name: "Nobody", email: noRoleEmail, password: "correct horse" });

    expect([parent.status, noRole.status]).toEqual([400, 400]);
    expect(parent.headers.get("set-cookie") ?? "").not.toContain("session_token");
    const rows = await getDb().select().from(users).where(inArray(users.email, [parentEmail, noRoleEmail]));
    expect(rows).toEqual([]);
  });

  it("refuses a second account with the same email and a short password", async () => {
    const email = uniqueEmail("aarav");
    await signUp({ name: "Aarav", email, password: "correct horse", role: "student" });

    expect((await signUp({ name: "Aarav again", email, password: "another one", role: "student" })).status).toBe(422);
    expect((await signUp({ name: "Short", email: uniqueEmail("short"), password: "short", role: "student" })).status).toBe(400);
  });
});
