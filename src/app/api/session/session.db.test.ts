import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignInResponse, type SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { users } from "@/db/schema";
import { startSession } from "@/server/auth/session";
import { POST as signIn } from "./route";

vi.mock("@/server/auth/session", () => ({ startSession: vi.fn(), endSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("POST /api/session against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    vi.mocked(startSession).mockReset();
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function postSignIn(body: unknown): Promise<{ status: number; user: SessionUser }> {
    const response = await signIn(new Request("http://echo.test/api/session", { method: "POST", body: JSON.stringify(body) }));
    const { user } = SignInResponse.parse(await response.json());
    createdUserIds.push(user.userId);
    return { status: response.status, user };
  }

  async function storedAppLanguage(userId: string): Promise<string | undefined> {
    const [row] = await getDb().select({ appLanguage: users.appLanguage }).from(users).where(eq(users.id, userId));
    return row?.appLanguage;
  }

  it("starts a student who signed in on the Hindi screen in Hindi", async () => {
    const { status, user } = await postSignIn({ name: "Riya", role: "student", appLanguage: "hi" });

    expect(status).toBe(200);
    expect(await storedAppLanguage(user.userId)).toBe("hi");
  });

  it("keeps the language out of the session itself", async () => {
    const { user } = await postSignIn({ name: "Riya", role: "student", appLanguage: "hi" });

    expect(user).toEqual({ userId: user.userId, name: "Riya", role: "student" });
    expect(vi.mocked(startSession).mock.calls[0]?.[0]).toEqual({ userId: user.userId, name: "Riya", role: "student" });
  });

  it("starts a student in English when the sign-in screen sent no language", async () => {
    const { user } = await postSignIn({ name: "Kabir", role: "student" });

    expect(await storedAppLanguage(user.userId)).toBe("en");
  });

  it("keeps a teacher in English even from the Hindi screen", async () => {
    const { user } = await postSignIn({ name: "Ms. Verma", role: "teacher", appLanguage: "hi" });

    expect(await storedAppLanguage(user.userId)).toBe("en");
  });

  it("refuses a language Echo doesn't offer", async () => {
    const response = await signIn(
      new Request("http://echo.test/api/session", {
        method: "POST",
        body: JSON.stringify({ name: "Riya", role: "student", appLanguage: "ta" }),
      }),
    );

    expect(response.status).toBe(400);
  });
});
