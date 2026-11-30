import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassSummary, UpdateClassResponse } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, memberships, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { rotateClassCode } from "@/server/classes/classes";
import { POST as joinClass } from "../../join/route";
import { DELETE as leaveClass } from "../membership/route";
import { POST as rotateCode } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("POST /api/classes/[classId]/code against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) await getDb().delete(users).where(inArray(users.id, userIds));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  function randomCode() {
    return crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
  }

  async function createClassFor(teacher: SessionUser) {
    const [row] = await getDb()
      .insert(classes)
      .values({ name: "Physics", code: randomCode(), teacherId: teacher.userId })
      .returning({ id: classes.id, code: classes.code });
    return row!;
  }

  function rotate(classId: string) {
    return rotateCode(new Request("http://echo.test", { method: "POST" }), { params: Promise.resolve({ classId }) });
  }

  function join(code: string) {
    return joinClass(new Request("http://echo.test", { method: "POST", body: JSON.stringify({ code }) }));
  }

  function leave(classId: string) {
    return leaveClass(new Request("http://echo.test", { method: "DELETE" }), { params: Promise.resolve({ classId }) });
  }

  async function isMember(classId: string, student: SessionUser) {
    const rows = await getDb()
      .select()
      .from(memberships)
      .where(and(eq(memberships.classId, classId), eq(memberships.userId, student.userId)));
    return rows.length === 1;
  }

  it("gives the class a new code: the old one stops working, the new one joins, and members stay", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const physics = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId: physics.id, userId: riya.userId });
    actAs(teacher);

    const response = await rotate(physics.id);

    expect(response.status).toBe(200);
    const { class: rotated } = UpdateClassResponse.parse(await response.json());
    expect(rotated).toEqual({ id: physics.id, name: "Physics", subject: null, code: expect.any(String), teacherName: "Mrs Iyer" });
    expect(rotated.code).not.toBe(physics.code);
    expect(await isMember(physics.id, riya)).toBe(true);

    const kabir = await createUser("Kabir", "student");
    actAs(kabir);
    expect((await join(physics.code)).status).toBe(404);
    expect(await isMember(physics.id, kabir)).toBe(false);
    expect((await join(rotated.code)).status).toBe(200);
    expect(await isMember(physics.id, kabir)).toBe(true);
  });

  it("keeps a student who left out when all they have is the old code", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const physics = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    actAs(riya);
    await join(physics.code);
    await leave(physics.id);
    actAs(teacher);
    await rotate(physics.id);
    actAs(riya);

    const rejoin = await join(physics.code);

    expect(rejoin.status).toBe(404);
    expect(await isMember(physics.id, riya)).toBe(false);
  });

  it("tries another code when the generated one is taken", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const physics = await createClassFor(teacher);
    const chemistry = await createClassFor(teacher);
    const fresh = randomCode();
    const codes = [chemistry.code, fresh];

    const rotated = await rotateClassCode(teacher, physics.id, () => codes.shift()!);

    expect(ClassSummary.parse(rotated)).toMatchObject({ id: physics.id, code: fresh });
    const [stored] = await getDb().select({ code: classes.code }).from(classes).where(eq(classes.id, chemistry.id));
    expect(stored).toEqual({ code: chemistry.code });
  });

  it("answers 404 to another teacher, 403 to a student, 401 signed out and 404 for a bad id, keeping the code", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const physics = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId: physics.id, userId: riya.userId });

    actAs(await createUser("Mr Das", "teacher"));
    expect((await rotate(physics.id)).status).toBe(404);
    expect((await rotate("not-an-id")).status).toBe(404);
    expect((await rotate(crypto.randomUUID())).status).toBe(404);
    actAs(riya);
    expect((await rotate(physics.id)).status).toBe(403);
    actAs(null);
    expect((await rotate(physics.id)).status).toBe(401);

    const [stored] = await getDb().select({ code: classes.code }).from(classes).where(eq(classes.id, physics.id));
    expect(stored).toEqual({ code: physics.code });
  });
});
