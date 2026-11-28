import { describe, expect, it } from "vitest";
import { classifyReply } from "./reply-intent";

describe("classifyReply", () => {
  it.each([
    ["Yes."],
    ["yes please"],
    ["Yeah!"],
    ["Okay"],
    ["Haan"],
    ["haan ji"],
    ["Ji."],
    ["theek hai"],
    ["हाँ"],
    ["हां जी"],
    ["ठीक है।"],
    ["ஆம்"],
    ["అవును"],
    ["ಹೌದು"],
    ["হ্যাঁ"],
    ["હા"],
  ])("hears %j as yes", (reply) => {
    expect(classifyReply(reply)).toBe("yes");
  });

  it.each([
    ["No."],
    ["no thanks"],
    ["Nope"],
    ["Nahi"],
    ["nahin"],
    ["Na"],
    ["नहीं"],
    ["இல்லை"],
    ["కాదు"],
    ["ಇಲ್ಲ"],
    ["না"],
    ["નહીં"],
  ])("hears %j as no", (reply) => {
    expect(classifyReply(reply)).toBe("no");
  });

  it.each([
    ["That's wrong."],
    ["thats wrong"],
    ["That’s wrong"],
    ["No, that's wrong!"],
    ["Not that."],
    ["Galat"],
    ["galat hai"],
    ["Ye galat hai."],
    ["गलत"],
    ["ग़लत है"],
    ["यह गलत है।"],
  ])("hears %j as wrong", (reply) => {
    expect(classifyReply(reply)).toBe("wrong");
  });

  it.each([
    ["Why is no gas produced?"],
    ["Why is my answer wrong?"],
    ["Haan but what is entropy?"],
    ["yes yes yes I want to know about pressure"],
    ["Galat formula kaunsa hai?"],
    ["Pressure badhane se kya hota hai?"],
    [""],
    ["   "],
  ])("does not treat %j as a reply", (text) => {
    expect(classifyReply(text)).toBeNull();
  });
});
