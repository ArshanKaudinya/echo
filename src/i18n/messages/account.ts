import type { Catalog } from "../catalog";

const en = {
  signOut: "Sign out",
  close: "Close",
  home: (appName: string) => `${appName}, home`,
  accountMenuLabel: (name: string) => `Account, ${name}`,
};

export const accountMessages: Catalog<typeof en> = {
  en,
  hi: {
    signOut: "साइन आउट",
    close: "बंद करें",
    home: (appName: string) => `${appName}, होम`,
    accountMenuLabel: (name: string) => `अकाउंट, ${name}`,
  },
};
