import { invitedClassPath } from "@/app/safe-next-path";
import type { InvitedClass } from "@/server/classes/class-preview-by-code";

export type JoinPageView =
  | { kind: "enter_code"; codeNotFound: boolean }
  | { kind: "invited"; invitedClass: InvitedClass; code: string; isMember: boolean; destination: string };

/**
 * What the join page shows. `code` is the link's code when it is well formed; `invitedClass` is the class it names.
 * A member is offered the class instead of joining it again, and either way the link's `next` is kept only when it
 * is a page of the invited class.
 */
export function joinPageView({
  code,
  invitedClass,
  joinedClassIds,
  next,
}: {
  code: string | null;
  invitedClass: InvitedClass | null;
  joinedClassIds: readonly string[];
  next: string | string[] | undefined;
}): JoinPageView {
  if (code === null || invitedClass === null) return { kind: "enter_code", codeNotFound: code !== null };
  return {
    kind: "invited",
    invitedClass,
    code,
    isMember: joinedClassIds.includes(invitedClass.id),
    destination: invitedClassPath(next, invitedClass.id),
  };
}
