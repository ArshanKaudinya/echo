import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { RECORDING_CHUNK_MS } from "../../src/contracts/enums";
import { DEMO_LECTURE_DIR, DEMO_LECTURE_MANIFEST, type DemoLecturePart } from "./demo-lecture";

const TEXT_TO_SPEECH_URL = "https://api.sarvam.ai/text-to-speech";
const MODEL = "bulbul:v4-flash";
const SPEAKER = "ritu_hi_edtech";
const SAMPLE_RATE = 24_000;
const AAC_BITRATE = 48_000;

/** Hindi in Devanagari and English terms in English, the way Bulbul reads code-mixed text best. */
const PART_TEXTS = [
  "Good morning, class. आज हम पढ़ेंगे Nutrition in Plants. हर living organism को energy चाहिए, और वो energy आती है food से. हम तो खाना खाते हैं, लेकिन plants अपना खाना खुद बनाते हैं. इसलिए plants को autotrophs कहते हैं, और हम जैसे जो दूसरों पर depend करते हैं, उन्हें heterotrophs.",
  "Plants खाना बनाते हैं photosynthesis से. इसके लिए चार चीज़ें चाहिए: sunlight, पानी, carbon dioxide, और chlorophyll. Chlorophyll वो green pigment है जो पत्तियों में होता है, और वही sunlight की energy को capture करता है. पानी roots से आता है, और carbon dioxide पत्तियों के छोटे छेदों से, जिन्हें stomata कहते हैं.",
  "तो photosynthesis में carbon dioxide और पानी मिलकर glucose बनाते हैं, और oxygen बाहर निकलती है. वही oxygen हम साँस में लेते हैं. Glucose बाद में starch बनकर store होता है. इसीलिए अगर किसी पत्ती पर iodine डालो, तो वो blue-black हो जाती है, क्योंकि वहाँ starch है.",
  "लेकिन सब plants autotrophs नहीं होते. Cuscuta, यानी अमरबेल, के पास chlorophyll नहीं होता, तो वो दूसरे plant से खाना लेता है. ऐसे plants को parasites कहते हैं. और pitcher plant कीड़ों को पकड़कर खाता है, क्योंकि उसकी मिट्टी में nitrogen कम होता है.",
];

const SarvamSpeech = z.object({ audios: z.array(z.string()).min(1) });

/**
 * Renders the demo lecture that `populate.ts` uploads: Sarvam Bulbul reads each part as WAV, its exact length is taken
 * from the WAV header, and macOS `afconvert` stores it as AAC. Run once when the lecture text changes; needs
 * SARVAM_API_KEY: `node --env-file=.env --import tsx scripts/visual/render-demo-lecture.ts`.
 */
async function main(): Promise<void> {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) throw new Error("Set SARVAM_API_KEY to render the demo lecture.");
  const scratch = await mkdtemp(path.join(tmpdir(), "echo-demo-lecture-"));
  try {
    const parts: DemoLecturePart[] = [];
    for (const [index, text] of PART_TEXTS.entries()) {
      const wav = await speak(apiKey, text);
      const durationMs = wavDurationMs(wav);
      if (durationMs > RECORDING_CHUNK_MS) {
        throw new Error(
          `Part ${index + 1} is ${durationMs} ms, longer than a ${RECORDING_CHUNK_MS} ms recording part.`,
        );
      }
      const file = `part-${index + 1}.m4a`;
      const wavPath = path.join(scratch, `part-${index + 1}.wav`);
      await writeFile(wavPath, wav);
      await promisify(execFile)("afconvert", [
        "-f",
        "m4af",
        "-d",
        "aac",
        "-b",
        String(AAC_BITRATE),
        wavPath,
        path.join(DEMO_LECTURE_DIR, file),
      ]);
      parts.push({ file, durationMs, text });
      console.log(`✓ ${file} · ${(durationMs / 1000).toFixed(1)} s`);
    }
    await writeFile(DEMO_LECTURE_MANIFEST, `${JSON.stringify({ speaker: `${MODEL} ${SPEAKER}`, parts }, null, 2)}\n`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function speak(apiKey: string, text: string): Promise<Buffer> {
  const response = await fetch(TEXT_TO_SPEECH_URL, {
    method: "POST",
    headers: { "api-subscription-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      text,
      language_code: "hi-IN",
      model: MODEL,
      speaker: SPEAKER,
      speech_sample_rate: SAMPLE_RATE,
      output_audio_codec: "wav",
    }),
  });
  if (!response.ok) throw new Error(`Sarvam HTTP ${response.status}: ${await response.text()}`);
  const { audios } = SarvamSpeech.parse(await response.json());
  return Buffer.from(audios.join(""), "base64");
}

/** Walks the RIFF chunks to the `fmt ` byte rate and the `data` size. */
function wavDurationMs(wav: Buffer): number {
  let byteRate = 0;
  for (let offset = 12; offset + 8 <= wav.length; ) {
    const id = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    if (id === "fmt ") byteRate = wav.readUInt32LE(offset + 16);
    if (id === "data" && byteRate > 0) return Math.round((Math.min(size, wav.length - offset - 8) / byteRate) * 1000);
    offset += 8 + size + (size % 2);
  }
  throw new Error("Sarvam's WAV has no fmt or data chunk.");
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
