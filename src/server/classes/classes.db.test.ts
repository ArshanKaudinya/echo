import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, memberships, users } from "@/db/schema";
import { countClassMembers } from "./classes";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("countClassMembers against a real database", () => {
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

  async function createUser(name: string, role: "teacher" | "student"): Promise<string> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return row!.id;
  }

  async function createClass(teacherId: string, name: string): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name, code, teacherId }).returning({ id: classes.id });
    return row!.id;
  }

  it("counts the class's members and nobody else's", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology");
    const physics = await createClass(teacherId, "Physics");
    const riya = await createUser("Riya", "student");
    const kabir = await createUser("Kabir", "student");
    await getDb()
      .insert(memberships)
      .values([
        { classId: biology, userId: riya },
        { classId: biology, userId: kabir },
        { classId: physics, userId: riya },
      ]);

    expect(await countClassMembers(biology)).toBe(2);
    expect(await countClassMembers(physics)).toBe(1);
  });

  it("is zero for a class nobody has joined", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");

    expect(await countClassMembers(await createClass(teacherId, "Chemistry"))).toBe(0);
  });
});
