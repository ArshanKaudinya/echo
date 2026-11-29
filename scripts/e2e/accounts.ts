import { ListClassesResponse } from "../../src/contracts/classes";
import { expect, expectStatus, runScenarios, step, withDatabase, type Reply, type Run } from "./harness";

const SESSION_COOKIE = /^(__Secure-)?echo\.session_token=/;

/**
 * Accounts through Better Auth: sign up, a wrong password, signing in again, signing out, a taken email, and an account
 * that has not chosen a role yet.
 */
export async function accounts(run: Run): Promise<void> {
  const person = await run.signUp("account holder", "student");
  await person.call(ListClassesResponse, "/api/classes");
  step("signed up with email and password", `${person.email} · the new session reads /api/classes`);

  const refused = expectStatus(await run.requestSignIn(person, `not ${person.password}`), 401);
  expect(!setsSessionCookie(refused), `a refused sign-in set a cookie: ${refused.headers.getSetCookie().join(", ")}`);
  step("a wrong password is refused (401)", "no session cookie set");

  const signedIn = await run.signIn(person);
  await signedIn.call(ListClassesResponse, "/api/classes");
  step("signed in again", "the new session reads /api/classes");

  expectStatus(await signedIn.request("/api/auth/sign-out", { method: "POST", body: "{}" }), 200);
  expectStatus(await signedIn.request("/api/classes"), 401);
  const page = expectStatus(await signedIn.request("/classes", { redirect: "manual" }), 307);
  const location = new URL(page.headers.get("location") ?? "", "http://echo.invalid");
  expect(
    location.pathname === "/" && location.searchParams.get("next") === "/classes",
    `the signed-out page redirects to ${page.headers.get("location")}`,
  );
  step("signed out", "the same cookie → 401 on /api/classes; /classes → 307 to sign-in, coming back to /classes");

  const taken = await run.anonymous.request("/api/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ name: `${run.id} copycat`, email: person.email, password: "another password", role: "teacher" }),
  });
  expectStatus(taken, 422);
  expect(!setsSessionCookie(taken), "a refused sign-up set a session cookie");
  const accountsWithEmail = await withDatabase(async (pool) => {
    const { rows } = await pool.query<{ count: number }>("select count(*)::int as count from users where email = $1", [
      person.email,
    ]);
    return rows[0]?.count;
  });
  expect(accountsWithEmail === 1, `${accountsWithEmail} accounts hold ${person.email}`);
  step("a second sign-up with the same email is refused (422)", "still one account for that email");

  const undecided = await run.signUp("undecided", null);
  const roleRoutes: [string, RequestInit][] = [
    ["/api/classes", { method: "GET" }],
    ["/api/classes", { method: "POST", body: JSON.stringify({ name: `${run.id} Never created`, subject: "Maths" }) }],
    ["/api/classes/join", { method: "POST", body: JSON.stringify({ code: "ABC123" }) }],
    ["/api/me/preferences", { method: "PATCH", body: JSON.stringify({ answerLanguage: "hi" }) }],
  ];
  for (const [route, init] of roleRoutes) expectStatus(await undecided.request(route, init), 401);
  step("an account without a role is refused on student and teacher routes (401)", `${roleRoutes.length} routes`);

  const chooseRole = (role: string) =>
    undecided.request("/api/me/role", { method: "POST", body: JSON.stringify({ role }) });
  expectStatus(await chooseRole("teacher"), 204);
  await undecided.call(ListClassesResponse, "/api/classes");
  expectStatus(await chooseRole("student"), 409);
  step("choosing a role opens the routes (204)", "/api/classes reads; choosing again → 409");
}

function setsSessionCookie(reply: Reply): boolean {
  return reply.headers.getSetCookie().some((cookie) => SESSION_COOKIE.test(cookie));
}

if (process.argv[1]?.endsWith("accounts.ts")) void runScenarios([accounts]);
