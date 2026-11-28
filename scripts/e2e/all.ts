import { accessControl } from "./access-control";
import { coreJourney } from "./core-journey";
import { discardDraft } from "./discard-draft";
import { runScenarios } from "./harness";

void runScenarios([coreJourney, discardDraft, accessControl]);
