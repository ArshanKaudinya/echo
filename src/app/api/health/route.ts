import { connection } from "next/server";
import { checkHealth } from "@/server/health";

export async function GET(): Promise<Response> {
  await connection();
  return Response.json(await checkHealth(), { headers: { "Cache-Control": "no-store" } });
}
