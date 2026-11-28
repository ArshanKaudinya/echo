import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassSummary } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { memberships, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { POST as joinClass } from "./join/route";
import { GET as listClasses, POST as createClass } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("classes API against a real database", () => {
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

  async function signedIn(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    const user = { userId: row.id, name, role };
    vi.mocked(getSession).mockResolvedValue(user);
    return user;
  }

  function jsonPost(body: unknown): Request {
    return new Request("http://echo.test", { method: "POST", body: JSON.stringify(body) });
  }

  it("creates a class with a six-character code and lists it for its teacher", async () => {
    await signedIn("Mrs Iyer", "teacher");

    const created = await createClass(jsonPost({ name: "Class 11 Chemistry" }));
    const { class: summary } = (await created.json()) as { class: ClassSummary };
    const listed = await (await listClasses()).json();

    expect(created.status).toBe(201);
    expect(ClassSummary.parse(summary)).toMatchObject({ name: "Class 11 Chemistry", teacherName: "Mrs Iyer" });
    expect(summary.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(listed).toEqual({ classes: [summary] });
  });

  it("refuses to let a student create a class", async () => {
    await signedIn("Riya", "student");

    const response = await createClass(jsonPost({ name: "Class 11 Chemistry" }));

    expect(response.status).toBe(403);
  });

  it("lets a student join by a lower-case code, twice, with one membership", async () => {
    await signedIn("Mrs Iyer", "teacher");
    const { class: created } = (await (await createClass(jsonPost({ name: "Physics" }))).json()) as {
      class: ClassSummary;
    };
    const student = await signedIn("Riya", "student");

    const first = await joinClass(jsonPost({ code: created.code.toLowerCase() }));
    const second = await joinClass(jsonPost({ code: created.code }));
    const rows = await getDb().select().from(memberships).where(inArray(memberships.userId, [student.userId]));

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ class: created, alreadyMember: false });
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ class: created, alreadyMember: true });
    expect(rows).toHaveLength(1);
    expect(await (await listClasses()).json()).toEqual({ classes: [created] });
  });

  it("answers an unknown code with 404 not_found", async () => {
    await signedIn("Riya", "student");

    const response = await joinClass(jsonPost({ code: "ZZZZZZ" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("shows a class to its members and hides it from everyone else", async () => {
    await signedIn("Mrs Iyer", "teacher");
    const { class: created } = (await (await createClass(jsonPost({ name: "Biology" }))).json()) as {
      class: ClassSummary;
    };

    const student = await signedIn("Outsider", "student");
    const beforeJoining = await findAccessibleClass(created.id, student);
    await joinClass(jsonPost({ code: created.code }));
    const afterJoining = await findAccessibleClass(created.id, student);

    expect(beforeJoining).toBeNull();
    expect(afterJoining).toEqual(created);
  });
});
