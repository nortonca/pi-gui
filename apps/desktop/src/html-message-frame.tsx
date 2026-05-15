import { useEffect, useMemo, useRef, useState } from "react";
import {
  HTML_MESSAGE_RESIZE_EVENT,
  HTML_MESSAGE_STATE_EVENT,
  isSerializableHtmlMessageState,
} from "./html-message-state";

const REQUIRED_CDNS = [
  '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>',
  '<link href="https://cdn.jsdelivr.net/npm/daisyui@5" rel="stylesheet">',
  '<script src="https://cdn.jsdelivr.net/npm/htmx.org@4"></script>',
  '<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3/dist/cdn.min.js"></script>',
  '<script src="https://cdn.jsdelivr.net/npm/lucide@latest/dist/umd/lucide.js"></script>',
] as const;

const OPTIONAL_CHART_JS = '<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>';

const CSP = [
  "default-src 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
  "img-src data: blob: https:",
  "font-src data: https://cdn.jsdelivr.net",
  "style-src 'unsafe-inline' https://cdn.jsdelivr.net",
  "script-src 'unsafe-inline' https://cdn.jsdelivr.net",
  "connect-src 'none'",
].join("; ");

export function HtmlMessageFrame({
  workspaceId,
  sessionId,
  messageId,
  html,
}: {
  readonly workspaceId: string;
  readonly sessionId: string;
  readonly messageId: string;
  readonly html: string;
}) {
  const [height, setHeight] = useState(220);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const lastPostedStateRef = useRef("");
  const lastPostedAtRef = useRef(0);
  const pendingStateRef = useRef<unknown>(undefined);
  const stateTimerRef = useRef<number | undefined>(undefined);
  const srcDoc = useMemo(
    () => buildHtmlMessageDocument(html, { workspaceId, sessionId, messageId }),
    [html, messageId, sessionId, workspaceId],
  );

  useEffect(() => {
    const flushPendingState = () => {
      if (pendingStateRef.current === undefined) {
        return;
      }
      const state = pendingStateRef.current;
      pendingStateRef.current = undefined;
      stateTimerRef.current = undefined;
      void window.piApp?.updateHtmlMessageState({ workspaceId, sessionId, messageId, state });
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || !isRecord(event.data)) {
        return;
      }
      if (
        event.data.workspaceId !== workspaceId ||
        event.data.sessionId !== sessionId ||
        event.data.messageId !== messageId
      ) {
        return;
      }
      if (event.data.type === HTML_MESSAGE_RESIZE_EVENT && typeof event.data.height === "number") {
        setHeight(Math.min(1200, Math.max(180, Math.ceil(event.data.height))));
        return;
      }
      if (event.data.type === HTML_MESSAGE_STATE_EVENT && isSerializableHtmlMessageState(event.data.state)) {
        const serialized = JSON.stringify(event.data.state);
        if (serialized === lastPostedStateRef.current) {
          return;
        }
        lastPostedStateRef.current = serialized;
        const elapsed = Date.now() - lastPostedAtRef.current;
        pendingStateRef.current = event.data.state;
        if (elapsed >= 250) {
          lastPostedAtRef.current = Date.now();
          if (stateTimerRef.current !== undefined) {
            window.clearTimeout(stateTimerRef.current);
          }
          flushPendingState();
        } else if (stateTimerRef.current === undefined) {
          stateTimerRef.current = window.setTimeout(() => {
            lastPostedAtRef.current = Date.now();
            flushPendingState();
          }, 250 - elapsed);
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      if (stateTimerRef.current !== undefined) {
        window.clearTimeout(stateTimerRef.current);
      }
    };
  }, [messageId, sessionId, workspaceId]);

  return (
    <section className="html-message" data-html-message-id={messageId}>
      <iframe
        className="html-message__frame"
        ref={frameRef}
        sandbox="allow-scripts allow-forms"
        srcDoc={srcDoc}
        style={{ height }}
        title="Assistant HTML message"
      />
    </section>
  );
}

function buildHtmlMessageDocument(
  input: string,
  target: { readonly workspaceId: string; readonly sessionId: string; readonly messageId: string },
): string {
  const html = input.trim() || "<!doctype html><html><head></head><body></body></html>";
  const documentHtml = normalizeHtmlDocument(looksLikeHtmlDocument(html) ? html : wrapHtmlFragment(html));
  const withHead = injectIntoHead(documentHtml, [
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(CSP)}">`,
    ...REQUIRED_CDNS.filter((tag) => !documentHtml.includes(extractCdnUrl(tag))),
    ...(usesChart(documentHtml) && !documentHtml.includes("https://cdn.jsdelivr.net/npm/chart.js@4") ? [OPTIONAL_CHART_JS] : []),
  ].join("\n"));

  return injectBeforeBodyEnd(withHead, buildBridgeScript(target));
}

function looksLikeHtmlDocument(value: string): boolean {
  return /<!doctype\s+html/i.test(value) || /<html[\s>]/i.test(value);
}

function wrapHtmlFragment(fragment: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>${fragment}</body></html>`;
}

function normalizeHtmlDocument(documentHtml: string): string {
  let next = documentHtml;
  if (!/<html[\s>]/i.test(next)) {
    next = `<!doctype html><html><head><meta charset="utf-8"></head><body>${next}`;
  }
  if (!/<head[\s>]/i.test(next)) {
    next = next.replace(/<html([^>]*)>/i, `<html$1><head><meta charset="utf-8"></head>`);
  }
  if (!/<body[\s>]/i.test(next)) {
    next = next.replace(/<\/head>/i, "</head><body>");
  }
  if (!/<\/body>/i.test(next)) {
    next = `${next}</body>`;
  }
  if (!/<\/html>/i.test(next)) {
    next = `${next}</html>`;
  }
  return next;
}

function injectIntoHead(documentHtml: string, content: string): string {
  if (/<head[\s>]/i.test(documentHtml)) {
    return documentHtml.replace(/<head([^>]*)>/i, `<head$1>\n${content}`);
  }
  return documentHtml.replace(/<html([^>]*)>/i, `<html$1>\n<head>${content}</head>`);
}

function injectBeforeBodyEnd(documentHtml: string, content: string): string {
  if (/<\/body>/i.test(documentHtml)) {
    return documentHtml.replace(/<\/body>/i, `${content}\n</body>`);
  }
  return `${documentHtml}\n${content}`;
}

function extractCdnUrl(tag: string): string {
  const match = tag.match(/https:\/\/[^"']+/);
  return match?.[0] ?? tag;
}

function usesChart(documentHtml: string): boolean {
  return /\bChart\s*\(/.test(documentHtml) || /new\s+Chart\b/.test(documentHtml) || /chart\.js/i.test(documentHtml);
}

function buildBridgeScript(target: { readonly workspaceId: string; readonly sessionId: string; readonly messageId: string }): string {
  return `<script>
(() => {
  const workspaceId = ${JSON.stringify(target.workspaceId)};
  const sessionId = ${JSON.stringify(target.sessionId)};
  const messageId = ${JSON.stringify(target.messageId)};
  const stateType = ${JSON.stringify(HTML_MESSAGE_STATE_EVENT)};
  const resizeType = ${JSON.stringify(HTML_MESSAGE_RESIZE_EVENT)};
  let stateTimer;
  let resizeTimer;

  const keyFor = (element, fallback) =>
    element.getAttribute("data-state-key") ||
    element.getAttribute("data-html-message-state") ||
    element.getAttribute("name") ||
    element.id ||
    fallback;

  const valueFor = (element) => {
    if (element instanceof HTMLInputElement) {
      if (element.type === "checkbox") return element.checked;
      if (element.type === "radio") return element.checked ? element.value : undefined;
      if (element.type === "range" || element.type === "number") return Number.isNaN(element.valueAsNumber) ? element.value : element.valueAsNumber;
      return element.value;
    }
    if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return element.value;
    return element.getAttribute("data-value") ?? element.textContent?.trim() ?? "";
  };

  const capture = () => {
    const controls = {};
    const expanded = {};
    const pressed = {};
    const order = {};
    document.querySelectorAll("input, textarea, select, [data-state-key], [data-html-message-state]").forEach((element, index) => {
      const key = keyFor(element, "control:" + index);
      const value = valueFor(element);
      if (value !== undefined) controls[key] = value;
    });
    document.querySelectorAll("[aria-expanded]").forEach((element, index) => {
      expanded[keyFor(element, "expanded:" + index)] = element.getAttribute("aria-expanded") === "true";
    });
    document.querySelectorAll("[aria-pressed]").forEach((element, index) => {
      pressed[keyFor(element, "pressed:" + index)] = element.getAttribute("aria-pressed") === "true";
    });
    document.querySelectorAll("[data-order-key]").forEach((element, index) => {
      const key = element.getAttribute("data-order-key") || "order:" + index;
      order[key] = Array.from(element.children).map((child, childIndex) =>
        child.getAttribute("data-id") || child.id || child.textContent?.trim() || String(childIndex)
      );
    });
    return {
      controls,
      expanded,
      pressed,
      order,
      activeElement: document.activeElement ? keyFor(document.activeElement, "active") : undefined,
      capturedAt: new Date().toISOString(),
    };
  };

  const postState = () => {
    window.parent.postMessage({ type: stateType, workspaceId, sessionId, messageId, state: capture() }, "*");
  };
  const scheduleState = () => {
    clearTimeout(stateTimer);
    stateTimer = setTimeout(postState, 120);
  };
  const postResize = () => {
    const height = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
    window.parent.postMessage({ type: resizeType, workspaceId, sessionId, messageId, height }, "*");
  };
  const scheduleResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(postResize, 50);
  };

  ["input", "change", "click", "pointerup", "drop"].forEach((eventName) => {
    document.addEventListener(eventName, () => {
      scheduleState();
      scheduleResize();
    }, true);
  });
  new MutationObserver(() => {
    scheduleState();
    scheduleResize();
    if (window.lucide?.createIcons) window.lucide.createIcons();
  }).observe(document.documentElement, { attributes: true, childList: true, subtree: true });
  window.addEventListener("load", () => {
    if (window.lucide?.createIcons) window.lucide.createIcons();
    postState();
    postResize();
  });
  scheduleState();
  scheduleResize();
})();
</script>`;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
