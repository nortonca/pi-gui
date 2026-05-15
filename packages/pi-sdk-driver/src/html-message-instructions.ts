import type { CreateAgentSessionOptions } from "@earendil-works/pi-coding-agent";

export const HTML_MESSAGE_SYSTEM_INSTRUCTION = [
  "Assistant response format:",
  "Every assistant response in this desktop chat UI must be a complete standalone HTML document.",
  "The HTML document is the actual assistant message body, replacing Markdown/plain text.",
  "Include <!doctype html>, <html>, <head>, and <body>.",
  "Do not output Markdown, code fences, plain text, or explanations outside the HTML document.",
  "Use Tailwind CSS, DaisyUI, HTMX, Alpine.js, and Lucide Icons via CDN when they help create a useful interactive message.",
  "Use Chart.js via CDN only when charts are useful.",
  "When interaction state is provided by the user message context, reflect that state in the next HTML document where relevant.",
].join("\n");

type AppendSystemPromptOverride = (base: string[]) => string[];

export function appendHtmlMessageSystemInstruction(base: string[]): string[] {
  if (base.some((entry) => entry.includes("Every assistant response in this desktop chat UI must be a complete standalone HTML document."))) {
    return base;
  }
  return [...base, HTML_MESSAGE_SYSTEM_INSTRUCTION];
}

export interface HtmlMessageResourceOptions {
  readonly resourceLoaderOptions?: {
    readonly appendSystemPromptOverride?: AppendSystemPromptOverride;
  };
}

export type HtmlMessageCreateAgentSessionOptions = CreateAgentSessionOptions & {
  readonly resourceLoaderOptions?: {
    readonly appendSystemPromptOverride?: AppendSystemPromptOverride;
  };
};
