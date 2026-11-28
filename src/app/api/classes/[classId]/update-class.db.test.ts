import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdateClassResponse } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, memberships, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { PATCH as updateClass } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PATCH /api/classes/[classId] against a real database", () => {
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

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return { userId: row.id, name, role };
  }

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function createClassFor(teacher: SessionUser, subject: string | null) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb()
      .insert(classes)
      .values({ name: "Class 7-B", subject, code, teacherId: teacher.userId })
      .returning({ id: classes.id, code: classes.code });
    if (!row) throw new Error("class insert returned nothing");
    return row;
  }

  function patch(classId: string, body: unknown) {
    return updateClass(new Request("http://echo.test", { method: "PATCH", body: JSON.stringify(body) }), {
      params: Promise.resolve({ classId }),
    });
  }

  async function storedClass(classId: string) {
    const [row] = await getDb().select({ name: classes.name, subject: classes.subject }).from(classes).where(eq(classes.id, classId));
    return row;
  }

  it("renames the teacher's class, trimming the name and subject", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const created = await createClassFor(teacher, "Science");
    actAs(teacher);

    const response = await patch(created.id, { name: "  Class 7-C  ", subject: " Biology " });

    expect(response.status).toBe(200);
    expect(UpdateClassResponse.parse(await response.json())).toEqual({
      class: { id: created.id, name: "Class 7-C", subject: "Biology", code: created.code, teacherName: "Mrs Iyer" },
    });
    expect(await storedClass(created.id)).toEqual({ name: "Class 7-C", subject: "Biology" });
  });

  it("clears the subject when it is null", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const created = await createClassFor(teacher, "Science");
    actAs(teacher);

    const response = await patch(created.id, { name: "Class 7-B", subject: null });

    expect(response.status).toBe(200);
    expect(await storedClass(created.id)).toEqual({ name: "Class 7-B", subject: null });
  });

  it("refuses a blank name with 400 and changes nothing", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const created = await createClassFor(teacher, "Science");
    actAs(teacher);

    const response = await patch(created.id, { name: "   ", subject: "Science" });

    expect(response.status).toBe(400);
    expect(await storedClass(created.id)).toEqual({ name: "Class 7-B", subject: "Science" });
  });

  it("answers 404 to another teacher and leaves the class as it was", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const created = await createClassFor(owner, "Science");
    actAs(await createUser("Mr Rao", "teacher"));

    const response = await patch(created.id, { name: "Taken over", subject: null });

    expect(response.status).toBe(404);
    expect(await storedClass(created.id)).toEqual({ name: "Class 7-B", subject: "Science" });
  });

  it("answers 404 to a student of the class", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const created = await createClassFor(owner, "Science");
    const student = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId: created.id, userId: student.userId });
    actAs(student);

    const response = await patch(created.id, { name: "Renamed by a student", subject: null });

    expect(response.status).toBe(404);
    expect(await storedClass(created.id)).toEqual({ name: "Class 7-B", subject: "Science" });
  });

  it("answers 404 to a malformed or unknown class id", async () => {
    actAs(await createUser("Mrs Iyer", "teacher"));

    const malformed = await patch("not-a-uuid", { name: "Class 7-C", subject: null });
    const unknown = await patch(crypto.randomUUID(), { name: "Class 7-C", subject: null });

    expect(malformed.status).toBe(404);
    expect(unknown.status).toBe(404);
  });
});
