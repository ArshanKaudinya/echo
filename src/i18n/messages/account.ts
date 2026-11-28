import type { Catalog } from "../catalog";

const en = {
  signOut: "Sign out",
  signOutTitle: "Sign out of Echo?",
  signOutWarningTeacher: "Echo has no passwords, so signing in again creates a new account without your classes.",
  signOutWarningStudent: "Echo has no passwords, so you'll join your classes again with their codes, and your doubts stay behind.",
  signOutConfirm: "Sign out",
  signOutCancel: "Stay signed in",
  close: "Close",
  home: (appName: string) => `${appName}, home`,
  accountMenuLabel: (name: string) => `Account, ${name}`,
};

export const accountMessages: Catalog<typeof en> = {
  en,
  hi: {
    signOut: "साइन आउट",
    signOutTitle: "Echo से साइन आउट करें?",
    signOutWarningTeacher: "Echo में पासवर्ड नहीं है, इसलिए दोबारा साइन इन करने पर आपकी क्लास के बिना नया खाता बनेगा।",
    signOutWarningStudent: "Echo में पासवर्ड नहीं है, इसलिए आपको कोड से अपनी क्लास फिर से जॉइन करनी होगी, और आपके पुराने डाउट नहीं दिखेंगे।",
    signOutConfirm: "साइन आउट",
    signOutCancel: "साइन इन रहें",
    close: "बंद करें",
    home: (appName: string) => `${appName}, होम`,
    accountMenuLabel: (name: string) => `अकाउंट, ${name}`,
  },
};
