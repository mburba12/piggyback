import { describe, expect, it } from "vitest";
import { answerText, imageTooLargeForAI } from "../src/lib/ai/analyzer";

describe("screenshot analysis", () => {
  it("reads the final answer, not a note written before a web search", () => {
    const content = [
      { type: "text", text: "Let me look up the current price." },
      { type: "server_tool_use" },
      { type: "web_search_tool_result" },
      { type: "text", text: '{"productName":"Tide PODS"}' },
    ];
    expect(JSON.parse(answerText(content))).toEqual({ productName: "Tide PODS" });
  });
  it("strips a ```json fence if one appears", () => {
    expect(answerText([{ type: "text", text: '```json\n{"a":1}\n```' }])).toBe('{"a":1}');
  });
  it("flags images over the AI size limit", () => {
    const b64 = (bytes: number) => "A".repeat(Math.ceil((bytes * 4) / 3));
    expect(imageTooLargeForAI({ base64: b64(4 * 1024 * 1024), mediaType: "image/png" })).toBe(false);
    expect(imageTooLargeForAI({ base64: b64(5.5 * 1024 * 1024), mediaType: "image/png" })).toBe(true);
  });
});
