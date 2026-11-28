import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, users } from "@/db/schema";
import { findClassPreview } from "./student-classes";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("class previews against a real database", () => {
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

  it("shows the class name, subject and teacher, but not the code", async () => {
    const [teacher] = await getDb().insert(users).values({ name: "Mrs Iyer", role: "teacher" }).returning({ id: users.id });
    createdUserIds.push(teacher!.id);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "Class 10 B", subject: "Chemistry", code, teacherId: teacher!.id })
      .returning({ id: classes.id });

    expect(await findClassPreview(klass!.id)).toEqual({
      name: "Class 10 B",
      subject: "Chemistry",
      teacherName: "Mrs Iyer",
    });
  });

  it("is null for a class that doesn't exist", async () => {
    expect(await findClassPreview(crypto.randomUUID())).toBeNull();
  });
});
