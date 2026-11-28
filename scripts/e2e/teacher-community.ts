import { JoinClassResponse } from "../../src/contracts/classes";
import { DoubtResponse, DoubtWallResponse } from "../../src/contracts/doubts";
import { DraftFaqsResponse, FaqResponse } from "../../src/contracts/faqs";
import { LectureInsightsResponse } from "../../src/contracts/insights";
import { AskQuestionResponse, CorrectAnswerResponse, ListReviewedQuestionsResponse } from "../../src/contracts/questions";
import { describeAnswer, expect, step, withDatabase, type Client, type Run } from "./harness";

/** Doubt Wall, "Me too", Insights, FAQ drafts and teacher corrections, end to end. */
export async function teacherCommunity(run: Run): Promise<void> {
  const teacher = await run.signIn("community teacher", "teacher");
  const created = await run.createClass(teacher, "Class 11 Chemistry (community)");
  const { lecture } = await run.publishFixtureLecture(teacher, created.id, "Le Chatelier's Principle");
  step("teacher published a lecture", `${lecture.topic} · ${lecture.segmentCount} segment(s)`);

  const author = await run.signIn("community student 1", "student");
  const classmate = await run.signIn("community student 2", "student");
  for (const student of [author, classmate]) {
    await student.call(JoinClassResponse, "/api/classes/join", {
      method: "POST",
      body: JSON.stringify({ code: created.code }),
    });
  }
  step("two students joined");

  const asked = await ask(author, created.id, "What happens to equilibrium when pressure increases?");
  step("student 1 asked", describeAnswer(asked.answer));
  expect(asked.answer.kind === "from_class", "expected an answer grounded in the lecture, so Insights can count it");

  const doubtsRoute = `/api/classes/${created.id}/doubts`;
  const postBody = (questionId: string) => ({ method: "POST", body: JSON.stringify({ questionId }) });
  const { doubt } = await author.call(DoubtResponse, doubtsRoute, postBody(asked.questionId));
  expect(doubt.postedByMe && doubt.meTooCount === 0, `posted doubt looks wrong: ${JSON.stringify(doubt)}`);
  step("student 1 posted the doubt", `"${doubt.text}"`);

  const postedAgain = await author.statusOf(doubtsRoute, postBody(asked.questionId));
  expect(postedAgain === 409, `posting the same doubt again returned ${postedAgain}, expected 409`);
  const followUp = await author.call(AskQuestionResponse, `/api/classes/${created.id}/questions`, {
    method: "POST",
    body: JSON.stringify({ heardText: "", finalText: "Explain it more simply", parentQuestionId: asked.questionId, followUp: "simpler" }),
  });
  const postedFollowUp = await author.statusOf(doubtsRoute, postBody(followUp.questionId));
  expect(postedFollowUp === 409, `posting a follow-up returned ${postedFollowUp}, expected 409`);
  step("posting it twice, or posting a follow-up, is refused", `${postedAgain}, ${postedFollowUp}`);

  const meTooRoute = `/api/doubts/${doubt.id}/me-too`;
  await classmate.call(DoubtResponse, meTooRoute, { method: "PUT" });
  const { doubt: afterTwoTaps } = await classmate.call(DoubtResponse, meTooRoute, { method: "PUT" });
  expect(
    afterTwoTaps.meTooCount === 1 && afterTwoTaps.meTooByMe && !afterTwoTaps.postedByMe,
    `"Me too" twice should count once: ${JSON.stringify(afterTwoTaps)}`,
  );
  step("student 2 tapped “Me too” twice", `count ${afterTwoTaps.meTooCount}`);

  const ownMeToo = await author.statusOf(meTooRoute, { method: "PUT" });
  expect(ownMeToo === 409, `"Me too" on your own doubt returned ${ownMeToo}, expected 409`);
  step("student 1 can't “Me too” their own doubt", String(ownMeToo));

  for (const viewer of [classmate, teacher]) {
    const raw = await (await viewer.fetchRaw(doubtsRoute)).text();
    expect(raw.includes(doubt.text), "the wall should show the doubt");
    expect(!raw.includes(author.userId), "the wall leaked the doubt's author");
  }
  step("the wall never names the author, to classmates or the teacher");

  const insights = await teacher.call(LectureInsightsResponse, `/api/lectures/${lecture.id}/insights`);
  const counted = insights.buckets.reduce((total, bucket) => total + bucket.doubtCount, 0);
  expect(counted >= 1, `Insights counted ${counted} doubt(s), expected at least 1`);
  step("Insights counted the doubt", insights.buckets.map((bucket) => bucket.doubtCount).join(" · "));

  const second = await ask(classmate, created.id, "Why does increasing pressure shift the equilibrium?");
  step("student 2 asked", describeAnswer(second.answer));
  expect(second.answer.kind === "from_class", "expected a second grounded question, so there are 2 to draft FAQs from");

  const { faqs } = await teacher.call(DraftFaqsResponse, `/api/lectures/${lecture.id}/faqs/draft`, { method: "POST" });
  const drafted = faqs.find((faq) => faq.status === "draft");
  expect(drafted !== undefined, `drafting returned no draft FAQ: ${JSON.stringify(faqs)}`);
  step("teacher drafted FAQs", faqs.map((faq) => `"${faq.question}" (asked by ${faq.askedCount})`).join("; "));

  const editedQuestion = `${drafted.question} (edited ${run.id})`;
  const { faq: edited } = await teacher.call(FaqResponse, `/api/faqs/${drafted.id}`, {
    method: "PATCH",
    body: JSON.stringify({ question: editedQuestion }),
  });
  const { faq: approved } = await teacher.call(FaqResponse, `/api/faqs/${edited.id}/approve`, { method: "POST" });
  expect(approved.status === "approved" && approved.question === editedQuestion, "the FAQ wasn't edited and approved");
  step("teacher edited and approved an FAQ", `"${approved.question}"`);

  const studentWall = await classmate.call(DoubtWallResponse, doubtsRoute);
  expect(
    studentWall.pinnedFaqs.some((faq) => faq.id === approved.id && faq.lectureTopic === lecture.topic),
    "the approved FAQ isn't pinned on the student's wall",
  );
  step("the FAQ is pinned on the student's Doubt Wall");

  const { questions } = await teacher.call(ListReviewedQuestionsResponse, `/api/lectures/${lecture.id}/questions`);
  expect(questions.some((question) => question.id === asked.questionId), "Echo's answers don't list student 1's question");
  const { question: corrected } = await teacher.call(
    CorrectAnswerResponse,
    `/api/questions/${asked.questionId}/teacher-answer`,
    {
      method: "PUT",
      body: JSON.stringify({ teacherAnswer: "Raising pressure shifts equilibrium towards the side with fewer gas moles." }),
    },
  );
  expect(corrected.teacherAnswer !== null, "the corrected answer wasn't saved");
  step("teacher corrected Echo's answer", `"${corrected.teacherAnswer}"`);

  const paraphrase = "If we increase the pressure, which way does the equilibrium move?";
  const reAsked = await ask(classmate, created.id, paraphrase);
  const distance = await withDatabase(async (pool) => {
    const { rows } = await pool.query<{ distance: number }>(
      `select corrected.embedding <=> asked.embedding as distance
         from questions corrected, questions asked
        where corrected.id = $1 and asked.id = $2`,
      [asked.questionId, reAsked.questionId],
    );
    return rows[0]?.distance;
  });
  step(
    "a classmate's paraphrase used the teacher's correction",
    `${describeAnswer(reAsked.answer)}\n    cosine distance to the corrected question: ${distance?.toFixed(3)}`,
  );
  expect(
    (reAsked.answer.kind === "from_class" && reAsked.answer.checkedByTeacher) || reAsked.answer.kind === "from_teacher",
    "the paraphrase didn't use the teacher's correction",
  );

  await teacher.send(`/api/doubts/${doubt.id}`, { method: "DELETE" });
  const afterRemoval = await classmate.call(DoubtWallResponse, doubtsRoute);
  expect(!afterRemoval.doubts.some((wallDoubt) => wallDoubt.id === doubt.id), "the removed doubt is still on the wall");
  step("teacher removed the doubt from the wall");
}

function ask(student: Client, classId: string, finalText: string) {
  return student.call(AskQuestionResponse, `/api/classes/${classId}/questions`, {
    method: "POST",
    body: JSON.stringify({ heardText: "", finalText, parentQuestionId: null, followUp: null }),
  });
}
