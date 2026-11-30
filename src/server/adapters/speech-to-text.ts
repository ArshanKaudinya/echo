import "server-only";
import type { AdapterResult, SpeechToText, Transcript } from "@/contracts/adapters";

export type SpeechToTextProvider = {
  name: string;
  keyEnv: string;
  speechToText: SpeechToText;
};

/**
 * Speech-to-text from the first provider whose key is set; when it fails, the next configured one tries the same audio.
 * With no key set at all, the result names every key that would make it work.
 */
export function speechToTextInOrder(providers: readonly SpeechToTextProvider[]): SpeechToText {
  const configured = () => providers.filter((provider) => provider.speechToText.isConfigured());

  return {
    isConfigured: () => configured().length > 0,
    async transcribe(audio, options): Promise<AdapterResult<Transcript>> {
      const available = configured();
      if (available.length === 0) {
        return {
          ok: false,
          reason: "key_not_set",
          missing: providers.map((provider) => provider.keyEnv),
        };
      }
      const failures: string[] = [];
      for (const provider of available) {
        const result = await provider.speechToText.transcribe(audio, options);
        if (result.ok || result.reason === "key_not_set") return result;
        failures.push(result.message);
        if (provider !== available.at(-1)) {
          console.warn(`[speech-to-text] ${provider.name} failed; trying the next provider. ${result.message}`);
        }
      }
      return {
        ok: false,
        reason: "provider_error",
        message: failures.join(" Then: "),
      };
    },
  };
}
