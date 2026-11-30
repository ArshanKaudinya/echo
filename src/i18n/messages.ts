import type { AppLanguage } from "@/contracts/enums";
import { shellMessages } from "./messages/shell";
import { lecturesMessages } from "./messages/lectures";
import { lectureMessages } from "./messages/lecture";
import { playerMessages } from "./messages/player";
import { transcriptMessages } from "./messages/transcript";
import { accountMessages } from "./messages/account";
import { askMessages } from "./messages/ask";
import { doubtsMessages } from "./messages/doubts";
import { myDoubtsMessages } from "./messages/my-doubts";
import { settingsMessages } from "./messages/settings";
import { teacherMessages } from "./messages/teacher";
import { teacherOverviewMessages } from "./messages/teacher-overview";
import { recordMessages } from "./messages/record";
import { homeMessages } from "./messages/home";
import { teacherHomeMessages } from "./messages/teacher-home";
import { practiceMessages } from "./messages/practice";
import { momentsMessages } from "./messages/moments";

/** One entry per feature; each feature owns its own file under ./messages. */
const catalogs = {
  account: accountMessages,
  shell: shellMessages,
  lectures: lecturesMessages,
  lecture: lectureMessages,
  player: playerMessages,
  transcript: transcriptMessages,
  ask: askMessages,
  doubts: doubtsMessages,
  myDoubts: myDoubtsMessages,
  settings: settingsMessages,
  teacher: teacherMessages,
  teacherOverview: teacherOverviewMessages,
  record: recordMessages,
  home: homeMessages,
  teacherHome: teacherHomeMessages,
  practice: practiceMessages,
  moments: momentsMessages,
};

type Catalogs = typeof catalogs;
export type Messages = { [Feature in keyof Catalogs]: Catalogs[Feature]["en"] };

export function getMessages(language: AppLanguage): Messages {
  return Object.fromEntries(
    Object.entries(catalogs).map(([feature, catalog]) => [feature, catalog[language]]),
  ) as Messages;
}
