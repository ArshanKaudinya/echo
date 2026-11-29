import { inArray } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, memberships, users } from "@/db/schema";
import { requireSession } from "@/server/auth/session";
import ClassLayout from "./layout";

vi.mock("@/server/auth/session", () => ({ requireSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("a deep link into a class, after sign-in", () => {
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
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  async function createClass(teacher: SessionUser, name: string, subject: string | null): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb()
      .insert(classes)
      .values({ name, subject, code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    return row!.id;
  }

  it("shows a member the lecture they were linked to", async () => {
    const teacher = await createUser("Ms. Verma", "teacher");
    const classId = await createClass(teacher, "Class 7-B", "Science");
    const riya = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId, userId: riya.userId });
    vi.mocked(requireSession).mockResolvedValue(riya);

    const rendered = await ClassLayout({ children: "The lecture", params: Promise.resolve({ classId }) });

    expect(rendered).toBe("The lecture");
  });

  it("shows a student who hasn't joined the class its preview instead of the lecture", async () => {
    const teacher = await createUser("Ms. Verma", "teacher");
    const classId = await createClass(teacher, "Class 7-B", "Science");
    const kabir = await createUser("Kabir", "student");
    vi.mocked(requireSession).mockResolvedValue(kabir);

    const rendered = await ClassLayout({ children: "The lecture", params: Promise.resolve({ classId }) });
    const html = renderToStaticMarkup(rendered);

    expect(html).not.toContain("The lecture");
    expect(html).toContain("Science · Class 7-B");
    expect(html).toContain("Ms. Verma");
    expect(html).toContain("You haven&#x27;t joined this class.");
  });
});
