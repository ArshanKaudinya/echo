import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { ClassSummary } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { getDb } from "@/db/client";
import { classes, memberships, users } from "@/db/schema";
import { generateClassCode } from "./class-code";

const CODE_ATTEMPTS = 8;

export class ClassCodeExhaustedError extends Error {
  override readonly name = "ClassCodeExhaustedError";

  constructor() {
    super(`No unused class code after ${CODE_ATTEMPTS} attempts.`);
  }
}

export async function createClass(
  teacher: SessionUser,
  { name, subject }: { name: string; subject: string | null },
  generateCode: () => string = generateClassCode,
): Promise<ClassSummary> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const [created] = await getDb()
      .insert(classes)
      .values({ name, subject, code: generateCode(), teacherId: teacher.userId })
      .onConflictDoNothing({ target: classes.code })
      .returning({ id: classes.id, name: classes.name, subject: classes.subject, code: classes.code });
    if (created) return { ...created, teacherName: teacher.name };
  }
  throw new ClassCodeExhaustedError();
}

const classSummaryColumns = {
  id: classes.id,
  name: classes.name,
  subject: classes.subject,
  code: classes.code,
  teacherName: users.name,
};

export async function listClasses(user: SessionUser): Promise<ClassSummary[]> {
  if (user.role === "teacher") {
    return getDb()
      .select(classSummaryColumns)
      .from(classes)
      .innerJoin(users, eq(users.id, classes.teacherId))
      .where(eq(classes.teacherId, user.userId))
      .orderBy(desc(classes.createdAt));
  }
  return getDb()
    .select(classSummaryColumns)
    .from(memberships)
    .innerJoin(classes, eq(classes.id, memberships.classId))
    .innerJoin(users, eq(users.id, classes.teacherId))
    .where(eq(memberships.userId, user.userId))
    .orderBy(desc(memberships.joinedAt));
}

/** Joining twice is a no-op that reports `alreadyMember`. Resolves null when no class has that code. */
export async function joinClassByCode(
  student: SessionUser,
  code: string,
): Promise<{ class: ClassSummary; alreadyMember: boolean } | null> {
  const [found] = await getDb()
    .select(classSummaryColumns)
    .from(classes)
    .innerJoin(users, eq(users.id, classes.teacherId))
    .where(eq(classes.code, code))
    .limit(1);
  if (!found) return null;

  const inserted = await getDb()
    .insert(memberships)
    .values({ classId: found.id, userId: student.userId })
    .onConflictDoNothing()
    .returning({ classId: memberships.classId });
  return { class: found, alreadyMember: inserted.length === 0 };
}

/** Resolves null when the class doesn't exist or isn't the teacher's. */
export async function updateClass(
  teacher: SessionUser,
  classId: string,
  { name, subject }: { name: string; subject: string | null },
): Promise<ClassSummary | null> {
  const [updated] = await getDb()
    .update(classes)
    .set({ name, subject })
    .where(and(eq(classes.id, classId), eq(classes.teacherId, teacher.userId)))
    .returning({ id: classes.id, name: classes.name, subject: classes.subject, code: classes.code });
  return updated ? { ...updated, teacherName: teacher.name } : null;
}

/**
 * Gives the class a fresh code, so the old one stops letting anyone join; current members stay. Resolves null when the
 * class doesn't exist or isn't the teacher's.
 */
export async function rotateClassCode(
  teacher: SessionUser,
  classId: string,
  generateCode: () => string = generateClassCode,
): Promise<ClassSummary | null> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    try {
      const [updated] = await getDb()
        .update(classes)
        .set({ code: generateCode() })
        .where(and(eq(classes.id, classId), eq(classes.teacherId, teacher.userId)))
        .returning({ id: classes.id, name: classes.name, subject: classes.subject, code: classes.code });
      return updated ? { ...updated, teacherName: teacher.name } : null;
    } catch (error) {
      if (!isClassCodeTaken(error)) throw error;
    }
  }
  throw new ClassCodeExhaustedError();
}

const UNIQUE_VIOLATION = "23505";

/** Drizzle wraps the driver's error, so the cause chain is searched. */
function isClassCodeTaken(error: unknown): boolean {
  for (let link = error; link instanceof Error; link = link.cause) {
    if ("code" in link && link.code === UNIQUE_VIOLATION && "constraint" in link && link.constraint === "classes_code_unique") {
      return true;
    }
  }
  return false;
}

/** Removes only the membership; the student's questions, doubts, votes and progress stay. Resolves false when they weren't a member. */
export async function leaveClass(student: SessionUser, classId: string): Promise<boolean> {
  const removed = await getDb()
    .delete(memberships)
    .where(and(eq(memberships.classId, classId), eq(memberships.userId, student.userId)))
    .returning({ classId: memberships.classId });
  return removed.length > 0;
}

export async function countClassMembers(classId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(memberships)
    .where(eq(memberships.classId, classId));
  return row?.count ?? 0;
}
