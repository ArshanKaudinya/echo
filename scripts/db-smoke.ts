import { cosineDistance, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import * as schema from "@/db/schema";

const SMOKE_MARKER = `smoke-${Date.now().toString(36)}`;

function randomUnitVector(dimensions: number): number[] {
  const raw = Array.from({ length: dimensions }, () => Math.random() - 0.5);
  const norm = Math.hypot(...raw);
  return raw.map((x) => x / norm);
}

async function countRows(db: ReturnType<typeof drizzle<typeof schema>>) {
  const [row] = await db.execute<{ users: number; classes: number; lectures: number; segments: number }>(sql`
    select (select count(*)::int from users) as users,
           (select count(*)::int from classes) as classes,
           (select count(*)::int from lectures) as lectures,
           (select count(*)::int from segments) as segments`).then((r) => r.rows);
  return row;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const { hostname } = new URL(connectionString);
  const pool = new Pool({ connectionString, max: 1 });
  const db = drizzle(pool, { schema });
  const createdUserIds: string[] = [];
  console.log(`target: ${hostname}`);
  const before = await countRows(db);
  console.log("rows before:", before);

  try {

    const [teacher] = await db
      .insert(schema.users)
      .values({ name: SMOKE_MARKER, role: "teacher" })
      .returning();
    if (!teacher) throw new Error("teacher insert returned nothing");
    createdUserIds.push(teacher.id);

    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await db
      .insert(schema.classes)
      .values({ name: `${SMOKE_MARKER} class`, code, teacherId: teacher.id })
      .returning();
    if (!klass) throw new Error("class insert returned nothing");

    const [lecture] = await db
      .insert(schema.lectures)
      .values({ classId: klass.id, topic: `${SMOKE_MARKER} topic`, status: "published" })
      .returning();
    if (!lecture) throw new Error("lecture insert returned nothing");

    const embedding = randomUnitVector(EMBEDDING_DIMENSIONS);
    const [segment] = await db
      .insert(schema.segments)
      .values({
        lectureId: lecture.id,
        position: 0,
        startMs: 0,
        endMs: 30_000,
        text: `${SMOKE_MARKER} segment`,
        transcription: "transcribed",
        audioPath: `smoke/${SMOKE_MARKER}.webm`,
        embedding,
      })
      .returning({ id: schema.segments.id });
    if (!segment) throw new Error("segment insert returned nothing");
    console.log(`created class ${klass.code}, lecture ${lecture.id}, segment ${segment.id}`);

    const distance = cosineDistance(schema.segments.embedding, embedding);
    const nearest = await db
      .select({ id: schema.segments.id, distance })
      .from(schema.segments)
      .innerJoin(schema.lectures, eq(schema.segments.lectureId, schema.lectures.id))
      .where(eq(schema.lectures.classId, klass.id))
      .orderBy(distance)
      .limit(1);
    console.log("similarity query result:", nearest);
    if (nearest[0]?.id !== segment.id) throw new Error("similarity query did not return the inserted segment");
    console.log("similarity query returned the inserted segment ✓");
  } finally {
    if (createdUserIds.length > 0) {
      await db.delete(schema.users).where(inArray(schema.users.id, createdUserIds));
    }
    const after = await countRows(db);
    console.log("rows after cleanup:", after);
    await pool.end();
    if (JSON.stringify(after) !== JSON.stringify(before)) throw new Error("cleanup left rows behind");
    console.log("cleanup restored the original row counts ✓");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
