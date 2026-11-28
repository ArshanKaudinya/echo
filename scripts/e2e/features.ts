import { conversation } from "./conversation";
import { glossaryAndLanguage } from "./glossary-language";
import { runScenarios } from "./harness";
import { teacherCommunity } from "./teacher-community";

/** Every phase-2 feature against the real endpoints; all scenarios share one run and its clean-up. */
void runScenarios([glossaryAndLanguage, conversation, teacherCommunity]);
