import { JoinClassResponse } from "../../src/contracts/classes";
import { BuildGlossaryResponse } from "../../src/contracts/glossary";
import { TranscribeQuestionResponse } from "../../src/contracts/questions";
import { UpdateProfileResponse } from "../../src/contracts/session";
import { expect, fixtureAudio, step, type Run } from "./harness";

/** Teacher publishes and builds the glossary; a student picks Hindi and asks by voice, corrected against the glossary. */
export async function glossaryAndLanguage(run: Run): Promise<void> {
  const teacher = await run.signIn("glossary teacher", "teacher");
  const created = await run.createClass(teacher, "Class 11 Chemistry (glossary)");
  const { lecture, upload } = await run.publishFixtureLecture(teacher, created.id, "Le Chatelier's Principle");
  step("lecture published for the glossary", `${upload.transcription}: "${upload.segment.text}"`);

  const glossary = await teacher.call(BuildGlossaryResponse, `/api/lectures/${lecture.id}/glossary`, { method: "POST" });
  step("glossary built", glossary.terms.map((term) => term.term).join(", ") || "(no special terms found)");
  expect(
    glossary.terms.every((term) => term.term.trim() !== ""),
    "the glossary returned an empty term",
  );

  const student = await run.signIn("glossary student", "student");
  await student.call(JoinClassResponse, "/api/classes/join", {
    method: "POST",
    body: JSON.stringify({ code: created.code }),
  });
  const { profile } = await student.call(UpdateProfileResponse, "/api/me", {
    method: "PATCH",
    body: JSON.stringify({ homeLanguage: "hi" }),
  });
  step("student set home language", `homeLanguage: ${profile.homeLanguage}`);
  expect(profile.homeLanguage === "hi", "home language was not saved as Hindi");

  const form = new FormData();
  form.set("audio", await fixtureAudio(), "question.m4a");
  const response = await student.fetchRaw(`/api/classes/${created.id}/questions/transcribe`, { method: "POST", body: form });
  expect(response.ok, `transcribe returned ${response.status}: ${await response.clone().text()}`);
  const heard = TranscribeQuestionResponse.parse(await response.json());
  step(
    "student question transcribed with Hindi hints and the glossary",
    [
      `heard:     "${heard.heardText}"`,
      `corrected: "${heard.correctedText}"`,
      `ambiguity: ${heard.ambiguity ? `Did you mean ${heard.ambiguity.candidates.join(" or ")}? (heard "${heard.ambiguity.heard}")` : "none"}`,
      `languages: ${heard.detectedLanguages.join(", ") || "none"}`,
      `timing:    ${response.headers.get("server-timing") ?? "no Server-Timing header"}`,
    ].join("\n    "),
  );
  expect(heard.heardText !== "", "Deepgram heard nothing in the fixture");
  expect(response.headers.has("server-timing"), "transcribe sent no Server-Timing header");
}
