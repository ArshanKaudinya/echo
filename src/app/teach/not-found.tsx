import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { AppHeader } from "@/components/app-header";
import { RouteMessage } from "@/components/route-message";
import { buttonClass } from "@/components/ui/button";
import { getMessages } from "@/i18n/messages";
import { requireSession } from "@/server/auth/session";

/** The teacher layout has no header of its own (home and each class bring theirs), so this one draws it. */
export default async function ClassNotFound() {
  const user = await requireSession();
  const { shell } = getMessages("en");

  return (
    <>
      <AppHeader language="en" homeHref="/teach" account={<AccountMenu name={user.name} role="teacher" />} />
      <main className="min-h-0 flex-1">
        <RouteMessage title={shell.classNotFoundTitle} body={shell.classNotFoundBody}>
          <Link href="/teach" className={buttonClass({ variant: "primary", size: 48 })}>
            {shell.backToClasses}
          </Link>
        </RouteMessage>
      </main>
    </>
  );
}
