import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, users } from "@/db/schema";
import { findClassPreviewByCode } from "./class-preview-by-code";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("findClassPreviewByCode against a real database", () => {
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

  async function createTeacher(name: string): Promise<string> {
    const [row] = await getDb().insert(users).values({ name, role: "teacher" }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return row!.id;
  }

  function uniqueCode(): string {
    return crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
  }

  it("names the class, its id and its teacher for a code, and nothing more", async () => {
    const teacherId = await createTeacher("Ms. Verma");
    const code = uniqueCode();
    const [created] = await getDb()
      .insert(classes)
      .values({ name: "Class 7-B", subject: "Science", code, teacherId })
      .returning({ id: classes.id });

    expect(await findClassPreviewByCode(code)).toEqual({
      id: created!.id,
      name: "Class 7-B",
      subject: "Science",
      teacherName: "Ms. Verma",
    });
  });

  it("keeps a class without a subject subject-less", async () => {
    const teacherId = await createTeacher("Mr. Rao");
    const code = uniqueCode();
    const [created] = await getDb().insert(classes).values({ name: "Class 8-C", code, teacherId }).returning({ id: classes.id });

    expect(await findClassPreviewByCode(code)).toEqual({
      id: created!.id,
      name: "Class 8-C",
      subject: null,
      teacherName: "Mr. Rao",
    });
  });

  it("is null when no class has the code", async () => {
    const teacherId = await createTeacher("Ms. Verma");
    await getDb().insert(classes).values({ name: "Class 7-B", code: uniqueCode(), teacherId });

    expect(await findClassPreviewByCode("000000")).toBeNull();
  });
});
