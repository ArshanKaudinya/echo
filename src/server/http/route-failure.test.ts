import { describe, expect, it, vi } from "vitest";
import { DatabaseNotConfiguredError } from "@/db/client";
import { classifyFailure } from "./route-failure";

vi.mock("@/server/auth/session", () => ({ endSession: vi.fn() }));

function pgError(fields: Record<string, string>): Error {
  return Object.assign(new Error("query failed"), fields);
}

function wrappedByDrizzle(cause: unknown): Error {
  return new Error("Failed query: insert into ...", { cause });
}

describe("classifyFailure", () => {
  it("treats a refused connection as an unreachable database", () => {
    expect(classifyFailure(wrappedByDrizzle(pgError({ code: "ECONNREFUSED" })))).toBe("database_unreachable");
  });

  it("treats a Postgres connection exception as an unreachable database", () => {
    expect(classifyFailure(pgError({ code: "08006" }))).toBe("database_unreachable");
  });

  it("treats a pool connect timeout as an unreachable database", () => {
    expect(classifyFailure(new Error("timeout exceeded when trying to connect"))).toBe("database_unreachable");
  });

  it("treats a missing DATABASE_URL as an unreachable database", () => {
    expect(classifyFailure(new DatabaseNotConfiguredError())).toBe("database_unreachable");
  });

  it("treats a foreign key into users as a session whose user is gone", () => {
    const error = pgError({ code: "23503", constraint: "classes_teacher_id_users_id_fk" });

    expect(classifyFailure(wrappedByDrizzle(error))).toBe("stale_session");
  });

  it("treats any other foreign key violation as unexpected", () => {
    const error = pgError({ code: "23503", constraint: "segments_lecture_id_lectures_id_fk" });

    expect(classifyFailure(wrappedByDrizzle(error))).toBe("unexpected");
  });

  it("treats an ordinary bug as unexpected", () => {
    expect(classifyFailure(new TypeError("Cannot read properties of undefined"))).toBe("unexpected");
  });
});
