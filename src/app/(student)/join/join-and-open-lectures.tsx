"use client";

import { useRouter } from "next/navigation";
import { JoinClassForm } from "../join-class-form";

export function JoinAndOpenLectures() {
  const router = useRouter();
  return <JoinClassForm onJoined={() => router.replace("/lectures")} />;
}
