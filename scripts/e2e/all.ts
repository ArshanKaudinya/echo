import { accessControl } from "./access-control";
import { accounts } from "./accounts";
import { coreJourney } from "./core-journey";
import { discardDraft } from "./discard-draft";
import { runScenarios } from "./harness";
import { manageClass } from "./manage-class";
import { secondReview } from "./second-review";

void runScenarios([
  accounts,
  coreJourney,
  discardDraft,
  accessControl,
  manageClass,
  secondReview,
]);
