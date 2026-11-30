import { invitedClassPath } from "@/app/safe-next-path";
import type { InvitedClass } from "@/server/classes/class-preview-by-code";

export type JoinPageView =
  | { kind: "enter_code"; notice: "hint" | "not_found" | "too_many_tries" }
  | {
      kind: "invited";
      invitedClass: InvitedClass;
      code: string;
      isMember: boolean;
      destination: string;
    };

/**
 * What the join page shows. `code` is the link's code when it is well formed; `invitedClass` is the class it names,
 * looked up only while the student is within the join limit (`lookupLimited` otherwise), so codes can't be guessed here.
 * A member is offered the class instead of joining it again, and either way the link's `next` is kept only when it
 * is a page of the invited class.
 */
export function joinPageView({
  code,
  invitedClass,
  lookupLimited,
  joinedClassIds,
  next,
}: {
  code: string | null;
  invitedClass: InvitedClass | null;
  lookupLimited: boolean;
  joinedClassIds: readonly string[];
  next: string | string[] | undefined;
}): JoinPageView {
  if (code === null) return { kind: "enter_code", notice: "hint" };
  if (lookupLimited) return { kind: "enter_code", notice: "too_many_tries" };
  if (invitedClass === null) return { kind: "enter_code", notice: "not_found" };
  return {
    kind: "invited",
    invitedClass,
    code,
    isMember: joinedClassIds.includes(invitedClass.id),
    destination: invitedClassPath(next, invitedClass.id),
  };
}
