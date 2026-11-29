import { getAuth } from "@/server/auth/auth";

/** Better Auth's endpoints: email sign-up and sign-in, Google, session and sign-out. */
export function GET(request: Request) {
  return getAuth().handler(request);
}

export function POST(request: Request) {
  return getAuth().handler(request);
}
