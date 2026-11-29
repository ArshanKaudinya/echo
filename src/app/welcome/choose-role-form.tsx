"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { z } from "zod";
import { callApi, jsonPost } from "@/app/call-api";
import type { Role } from "@/contracts/enums";
import type { ChooseRoleRequest } from "@/contracts/session";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";

export function ChooseRoleForm() {
  const { shell } = useMessages();
  const appLanguage = useLanguage();
  const router = useRouter();
  const [role, setRole] = useState<Role>("student");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function choose() {
    setError(null);
    startTransition(async () => {
      const body: ChooseRoleRequest = { role, appLanguage };
      const result = await callApi("/api/me/role", jsonPost(body), z.null());
      if (!result.ok && result.failure.status !== 409) {
        setError(result.failure.message);
        return;
      }
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <SegmentedControl
          legend={shell.roleLegend}
          name="role"
          layout="fill"
          options={[
            { value: "teacher", label: shell.roleTeacher },
            { value: "student", label: shell.roleStudent },
          ]}
          value={role}
          onChange={setRole}
        />
        <p className="text-14 leading-normal text-ink-soft">
          {role === "teacher" ? shell.roleHintTeacher : shell.roleHintStudent}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
      <Button variant="primary" size={48} pending={isPending} onClick={choose}>
        {shell.welcomeContinue}
      </Button>
    </div>
  );
}
