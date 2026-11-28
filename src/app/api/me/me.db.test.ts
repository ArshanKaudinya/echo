import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdateProfileResponse, type SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { PATCH as updateProfile } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PATCH /api/me against a real database", () => {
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

  it("saves a student's home language and returns the profile", async () => {
    const student = await signedInAs("Riya", "student");

    const response = await updateProfile(patch({ homeLanguage: "hi" }));
    const [row] = await getDb().select({ homeLanguage: users.homeLanguage }).from(users).where(eq(users.id, student.userId));

    expect(response.status).toBe(200);
    expect(UpdateProfileResponse.parse(await response.json())).toEqual({
      profile: { id: student.userId, name: "Riya", role: "student", homeLanguage: "hi" },
    });
    expect(row).toEqual({ homeLanguage: "hi" });
  });

  it("goes back to English only", async () => {
    const student = await signedInAs("Riya", "student");
    await getDb().update(users).set({ homeLanguage: "ta" }).where(eq(users.id, student.userId));

    const response = await updateProfile(patch({ homeLanguage: null }));

    expect(UpdateProfileResponse.parse(await response.json()).profile.homeLanguage).toBeNull();
  });

  it("lets a teacher set one too", async () => {
    await signedInAs("Mrs Iyer", "teacher");

    const response = await updateProfile(patch({ homeLanguage: "kn" }));

    expect(response.status).toBe(200);
  });

  it.each([{ homeLanguage: "fr" }, {}, "hi"])("rejects %j", async (body) => {
    await signedInAs("Riya", "student");

    const response = await updateProfile(patch(body));

    expect(response.status).toBe(400);
  });

  it("asks a signed-out visitor to sign in", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    const response = await updateProfile(patch({ homeLanguage: "hi" }));

    expect(response.status).toBe(401);
  });

  it("returns 404 when the signed-in user no longer exists", async () => {
    const student = await signedInAs("Riya", "student");
    await getDb().delete(users).where(eq(users.id, student.userId));

    const response = await updateProfile(patch({ homeLanguage: "hi" }));

    expect(response.status).toBe(404);
  });
});
