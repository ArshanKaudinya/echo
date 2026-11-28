import { accessControl } from "./access-control";
import { coreJourney } from "./core-journey";
import { discardDraft } from "./discard-draft";
import { runScenarios } from "./harness";
import { manageClass } from "./manage-class";

void runScenarios([coreJourney, discardDraft, accessControl, manageClass]);
