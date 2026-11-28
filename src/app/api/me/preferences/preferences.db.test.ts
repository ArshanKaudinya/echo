import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PreferencesResponse, type SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { PATCH as updatePreferences } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PATCH /api/me/preferences against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function signedInAs(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    const user = { userId: row.id, name, role };
    vi.mocked(getSession).mockResolvedValue(user);
    return user;
  }

  function patch(body: unknown) {
    return new Request("http://echo.test", { method: "PATCH", body: JSON.stringify(body) });
  }

  it("changes only the preferences sent and returns all of them", async () => {
    const student = await signedInAs("Riya", "student");
    await getDb().update(users).set({ appLanguage: "hi", textSize: "L" }).where(eq(users.id, student.userId));

    const response = await updatePreferences(patch({ answerLanguage: "hinglish" }));
    const [row] = await getDb()
      .select({ appLanguage: users.appLanguage, answerLanguage: users.answerLanguage, textSize: users.textSize })
      .from(users)
      .where(eq(users.id, student.userId));

    expect(response.status).toBe(200);
    expect(PreferencesResponse.parse(await response.json())).toEqual({
      preferences: { appLanguage: "hi", answerLanguage: "hinglish", textSize: "L" },
    });
    expect(row).toEqual({ appLanguage: "hi", answerLanguage: "hinglish", textSize: "L" });
  });

  it.each([{}, { textSize: "XXL" }, { nickname: "Ri" }, "hi"])("rejects %j with 400", async (body) => {
    await signedInAs("Riya", "student");

    const response = await updatePreferences(patch(body));

    expect(response.status).toBe(400);
  });

  it("refuses a teacher with 403 and leaves their row alone", async () => {
    const teacher = await signedInAs("Mrs Iyer", "teacher");

    const response = await updatePreferences(patch({ textSize: "S" }));
    const [row] = await getDb().select({ textSize: users.textSize }).from(users).where(eq(users.id, teacher.userId));

    expect(response.status).toBe(403);
    expect(row).toEqual({ textSize: "M" });
  });

  it("asks a signed-out visitor to sign in", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    const response = await updatePreferences(patch({ textSize: "S" }));

    expect(response.status).toBe(401);
  });

  it("returns 404 when the signed-in student no longer exists", async () => {
    const student = await signedInAs("Riya", "student");
    await getDb().delete(users).where(eq(users.id, student.userId));

    const response = await updatePreferences(patch({ textSize: "S" }));

    expect(response.status).toBe(404);
  });
});
