import { describe, expect, it, vi } from "vitest";
import type { AdapterResult, Completion } from "@/contracts/adapters";
import { buildLectureGlossary, type GlossaryDependencies } from "./build-lecture-glossary";

const lecture = { id: "6f1c1f9e-3b5c-4a52-9a43-2d7d3f6f0a01", classId: "0b3a8c55-1d2e-4f60-8a7b-9c0d1e2f3a4b" };

function fakeDependencies(transcript: string, reply: AdapterResult<Completion>) {
  const replaceLectureTerms = vi.fn<GlossaryDependencies["replaceLectureTerms"]>(async (_lecture, terms) =>
    terms.map((term, index) => ({ id: `00000000-0000-4000-8000-00000000000${index}`, term })),
  );
  const complete = vi.fn<GlossaryDependencies["languageModel"]["complete"]>().mockResolvedValue(reply);
  const deps: GlossaryDependencies = {
    languageModel: { complete },
    readLectureTranscript: vi.fn().mockResolvedValue(transcript),
    replaceLectureTerms,
  };
  return { deps, complete, replaceLectureTerms };
}

describe("buildLectureGlossary", () => {
  it("asks the model once and stores the cleaned terms", async () => {
    const { deps, complete, replaceLectureTerms } = fakeDependencies("Le Chatelier's principle says the equilibrium shifts.", {
      ok: true,
      value: { text: '{"terms":["Le Chatelier\'s principle"," equilibrium ","Equilibrium"]}' },
    });

    const outcome = await buildLectureGlossary(deps, lecture);

    expect(complete).toHaveBeenCalledOnce();
    expect(complete.mock.calls[0]![0].messages[0]!.content).toContain("Le Chatelier's principle says the equilibrium shifts.");
    expect(replaceLectureTerms).toHaveBeenCalledExactlyOnceWith(lecture, ["Le Chatelier's principle", "equilibrium"]);
    expect(outcome).toEqual({
      ok: true,
      terms: [
        { id: "00000000-0000-4000-8000-000000000000", term: "Le Chatelier's principle" },
        { id: "00000000-0000-4000-8000-000000000001", term: "equilibrium" },
      ],
    });
  });

  it("stores an empty glossary without calling the model when the lecture has no transcript", async () => {
    const { deps, complete, replaceLectureTerms } = fakeDependencies("  ", { ok: true, value: { text: "{}" } });

    const outcome = await buildLectureGlossary(deps, lecture);

    expect(complete).not.toHaveBeenCalled();
    expect(replaceLectureTerms).toHaveBeenCalledExactlyOnceWith(lecture, []);
    expect(outcome).toEqual({ ok: true, terms: [] });
  });

  it("passes a missing key through and stores nothing", async () => {
    const { deps, replaceLectureTerms } = fakeDependencies("Pressure shifts the equilibrium.", {
      ok: false,
      reason: "key_not_set",
      missing: ["GEMINI_API_KEY"],
    });

    const outcome = await buildLectureGlossary(deps, lecture);

    expect(outcome).toEqual({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });
    expect(replaceLectureTerms).not.toHaveBeenCalled();
  });

  it("reports a malformed reply as a provider error and keeps the old glossary", async () => {
    const { deps, replaceLectureTerms } = fakeDependencies("Pressure shifts the equilibrium.", {
      ok: true,
      value: { text: "Here are the terms: catalyst" },
    });

    const outcome = await buildLectureGlossary(deps, lecture);

    expect(outcome).toEqual({ ok: false, reason: "provider_error", message: "The glossary reply was not the expected JSON." });
    expect(replaceLectureTerms).not.toHaveBeenCalled();
  });
});
