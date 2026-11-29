import type { Catalog } from "../catalog";

const en = {
  signOut: "Sign out",
  signOutFailed: "Couldn't sign out. Check your connection and try again.",
  close: "Close",
  home: (appName: string) => `${appName}, home`,
  accountMenuLabel: (name: string) => `Account, ${name}`,
};

export const accountMessages: Catalog<typeof en> = {
  en,
  hi: {
    signOut: "साइन आउट",
    signOutFailed: "साइन आउट नहीं हो पाया। इंटरनेट देखकर फिर से कोशिश करें।",
    close: "बंद करें",
    home: (appName: string) => `${appName}, होम`,
    accountMenuLabel: (name: string) => `अकाउंट, ${name}`,
  },
};
