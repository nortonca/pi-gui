export interface HtmlMessageStateEnvelope {
  readonly controls: Record<string, unknown>;
  readonly expanded: Record<string, boolean>;
  readonly pressed: Record<string, boolean>;
  readonly order: Record<string, readonly string[]>;
  readonly activeElement?: string;
  readonly capturedAt: string;
}

export const HTML_MESSAGE_STATE_EVENT = "pi-gui:html-message-state";
export const HTML_MESSAGE_RESIZE_EVENT = "pi-gui:html-message-resize";
export const MAX_HTML_MESSAGE_STATE_BYTES = 64 * 1024;

export function isSerializableHtmlMessageState(value: unknown): boolean {
  try {
    const serialized = JSON.stringify(value);
    return typeof serialized === "string" && serialized.length <= MAX_HTML_MESSAGE_STATE_BYTES;
  } catch {
    return false;
  }
}

export function latestHtmlMessageState(
  transcript: readonly {
    readonly kind: string;
    readonly role?: string;
    readonly messageFormat?: string;
    readonly interactionState?: unknown;
    readonly id?: string;
    readonly createdAt?: string;
  }[],
): { readonly messageId: string; readonly state: unknown; readonly capturedAt?: string } | undefined {
  for (let index = transcript.length - 1; index >= 0; index -= 1) {
    const item = transcript[index];
    if (
      item?.kind === "message" &&
      item.role === "assistant" &&
      item.messageFormat === "htmlDocument" &&
      item.interactionState !== undefined &&
      typeof item.id === "string"
    ) {
      return {
        messageId: item.id,
        state: item.interactionState,
        capturedAt: item.createdAt,
      };
    }
  }
  return undefined;
}
