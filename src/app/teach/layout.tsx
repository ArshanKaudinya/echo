import { redirect } from "next/navigation";
import { requireSession } from "@/server/auth/session";
import { checkHealth } from "@/server/health";
import { I18nProvider } from "@/i18n/i18n-provider";
import { StatusBanner } from "@/components/status-banner/status-banner";
import { ToastProvider } from "@/components/ui/toast";

export default async function TeachLayout({ children }: LayoutProps<"/teach">) {
  const user = await requireSession();
  if (user.role !== "teacher") redirect("/");
  const health = await checkHealth();

  return (
    <I18nProvider language="en">
      <div className="flex h-dvh flex-col overflow-hidden">
        <StatusBanner health={health} />
        <ToastProvider>{children}</ToastProvider>
      </div>
    </I18nProvider>
  );
}
