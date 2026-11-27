import { requireSession } from "@/server/auth/session";
import { StudentHome } from "./student-home";
import { TeacherHome } from "./teacher-home";

export default async function ClassHomePage({ params }: PageProps<"/classes/[classId]">) {
  const { classId } = await params;
  const user = await requireSession();

  return user.role === "teacher" ? <TeacherHome classId={classId} /> : <StudentHome classId={classId} />;
}
