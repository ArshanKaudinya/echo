import { redirect } from "next/navigation";

/** The home page sends a teacher to their newest class, or to `/teach/new` when they have none. */
export default function TeachIndexPage() {
  redirect("/");
}
