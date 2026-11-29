import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { users } from "@/db/schema";
import { getAccount } from "@/server/auth/session";
import { POST as chooseRole } from "./route";

vi.mock("@/server/auth/session", () => ({ getAccount: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("POST /api/me/role against a real database", () => {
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

  async function signedInAs(name: string, role: Role | null): Promise<string> {
    const email = `${randomUUID()}@role.test`;
    const [row] = await getDb().insert(users).values({ name, email, role }).returning({ id: users.id });
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    vi.mocked(getAccount).mockResolvedValue({ userId: row.id, name, email, role });
    return row.id;
  }

  async function storedRole(userId: string): Promise<Role | null | undefined> {
    const [row] = await getDb().select({ role: users.role }).from(users).where(eq(users.id, userId));
    return row?.role;
  }

  function post(body: unknown) {
    return new Request("http://echo.test/api/me/role", { method: "POST", body: JSON.stringify(body) });
  }

  it("asks a signed-out visitor to sign in", async () => {
    vi.mocked(getAccount).mockResolvedValue(null);

    const response = await chooseRole(post({ role: "student" }));

    expect(response.status).toBe(401);
  });

  it.each([{}, { role: "principal" }, { role: null }, "teacher"])("rejects %j with 400 and sets no role", async (body) => {
    const userId = await signedInAs("Kavya", null);

    const response = await chooseRole(post(body));

    expect(response.status).toBe(400);
    expect(await storedRole(userId)).toBeNull();
  });

  it("sets the role of an account that has none and replies 204", async () => {
    const userId = await signedInAs("Kavya", null);

    const response = await chooseRole(post({ role: "teacher" }));

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(await storedRole(userId)).toBe("teacher");
  });

  it("refuses with 409 and keeps the role an account already has", async () => {
    const userId = await signedInAs("Mrs Iyer", "teacher");

    const response = await chooseRole(post({ role: "student" }));

    expect(response.status).toBe(409);
    expect(await storedRole(userId)).toBe("teacher");
  });

  it("keeps the first choice when a second choice arrives later", async () => {
    const userId = await signedInAs("Kavya", null);

    const first = await chooseRole(post({ role: "student" }));
    const second = await chooseRole(post({ role: "teacher" }));

    expect([first.status, second.status]).toEqual([204, 409]);
    expect(await storedRole(userId)).toBe("student");
  });

  it("keeps the language a new student picked before signing up with Google", async () => {
    const userId = await signedInAs("Kavya", null);

    await chooseRole(post({ role: "student", appLanguage: "hi" }));

    const [row] = await getDb().select({ appLanguage: users.appLanguage }).from(users).where(eq(users.id, userId));
    expect(row?.appLanguage).toBe("hi");
  });

  it("keeps a new teacher in English, whatever language arrives", async () => {
    const userId = await signedInAs("Mrs Iyer", null);

    await chooseRole(post({ role: "teacher", appLanguage: "hi" }));

    const [row] = await getDb().select({ appLanguage: users.appLanguage }).from(users).where(eq(users.id, userId));
    expect(row?.appLanguage).toBe("en");
  });

  it("changes only the signed-in account", async () => {
    const [bystander] = await getDb()
      .insert(users)
      .values({ name: "Meera", email: `${randomUUID()}@role.test`, role: null })
      .returning({ id: users.id });
    if (!bystander) throw new Error("user insert returned nothing");
    createdUserIds.push(bystander.id);
    const userId = await signedInAs("Ravi", null);

    const response = await chooseRole(post({ role: "student" }));

    expect(response.status).toBe(204);
    expect(await storedRole(userId)).toBe("student");
    expect(await storedRole(bystander.id)).toBeNull();
  });
});
