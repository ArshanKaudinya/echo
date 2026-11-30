import { accessControl } from "./access-control";
import { accounts } from "./accounts";
import { coreJourney } from "./core-journey";
import { discardDraft } from "./discard-draft";
import { runScenarios } from "./harness";
import { manageClass } from "./manage-class";

void runScenarios([
  accounts,
  coreJourney,
  discardDraft,
  accessControl,
  manageClass,
]);
