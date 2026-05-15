import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import {
  createNamedThread,
  getSelectedTranscript,
  getDesktopState,
  launchDesktop,
  makeUserDataDir,
  makeWorkspace,
  selectSession,
  streamAssistantDeltas,
  waitForWorkspaceByPath,
} from "../helpers/electron-app";

const execFileAsync = promisify(execFile);

test("renders new assistant responses as sandboxed HTML messages and captures interaction state", async () => {
  const userDataDir = await makeUserDataDir();
  const workspacePath = await makeWorkspace("html-message-workspace");
  const harness = await launchDesktop(userDataDir, {
    initialWorkspaces: [workspacePath],
    testMode: "background",
  });

  try {
    const window = await harness.firstWindow();
    await waitForWorkspaceByPath(window, workspacePath);
    await createNamedThread(window, "HTML message session");

    await streamAssistantDeltas(harness, window, [
      "<!doctype html><html><head><title>Interactive response</title></head><body>",
      "<main><label for=\"answer\">Answer</label><input id=\"answer\" name=\"answer\" value=\"initial\">",
      "<button id=\"toggle\" aria-pressed=\"false\">Toggle</button></main></body></html>",
    ]);

    const frame = window.frameLocator(".html-message__frame").first();
    await expect(frame.locator("#answer")).toHaveValue("initial");
    await expect(window.locator(".message__content")).toHaveCount(0);

    const iframeHasNoBridge = await frame.locator("body").evaluate(() => Boolean(window.parent !== window && (window as typeof window & { piApp?: unknown }).piApp));
    expect(iframeHasNoBridge).toBe(false);

    await frame.locator("#answer").fill("captured state");
    await expect
      .poll(async () => {
        const transcript = await getSelectedTranscript(window);
        const assistant = transcript?.transcript.find(
          (item) => item.kind === "message" && item.role === "assistant" && item.messageFormat === "htmlDocument",
        );
        return JSON.stringify(assistant?.interactionState ?? {});
      }, { timeout: 15_000 })
      .toContain("captured state");
  } finally {
    await harness.close();
  }
});

test("targets iframe interaction state without changing selected sidebar session", async () => {
  const userDataDir = await makeUserDataDir();
  const workspacePath = await makeWorkspace("html-sidebar-stability-workspace");
  const harness = await launchDesktop(userDataDir, {
    initialWorkspaces: [workspacePath],
    testMode: "background",
  });

  try {
    const window = await harness.firstWindow();
    await waitForWorkspaceByPath(window, workspacePath);
    await createNamedThread(window, "HTML state source");
    await streamAssistantDeltas(harness, window, [
      "<!doctype html><html><head><title>Stateful card</title></head><body>",
      "<label for=\"stateful\">State</label><input id=\"stateful\" name=\"stateful\" value=\"source\">",
      "</body></html>",
    ]);
    const sourceTranscript = await getSelectedTranscript(window);
    const sourceMessage = sourceTranscript?.transcript.find((item) => item.kind === "message" && item.role === "assistant");
    expect(sourceMessage).toBeTruthy();

    await createNamedThread(window, "Sidebar target");
    const selectedBefore = await getDesktopState(window);
    const targetSessionId = selectedBefore.selectedSessionId;

    const frame = window.frameLocator(".html-message__frame").first();
    await selectSession(window, "HTML state source");
    await expect(frame.locator("#stateful")).toHaveValue("source");
    await selectSession(window, "Sidebar target");

    await window.evaluate(
      async ({ workspaceId, sessionId, messageId }) => {
        const app = window.piApp;
        if (!app) {
          throw new Error("piApp IPC bridge is unavailable");
        }
        await app.updateHtmlMessageState({
          workspaceId,
          sessionId,
          messageId,
          state: {
            controls: { stateful: "late update" },
            expanded: {},
            pressed: {},
            order: {},
            capturedAt: new Date().toISOString(),
          },
        });
      },
      {
        workspaceId: sourceTranscript?.workspaceId ?? "",
        sessionId: sourceTranscript?.sessionId ?? "",
        messageId: sourceMessage?.id ?? "",
      },
    );

    await expect
      .poll(async () => {
        const state = await getDesktopState(window);
        return state.selectedSessionId;
      }, { timeout: 5_000 })
      .toBe(targetSessionId);

  } finally {
    await harness.close();
  }
});

test("does not contain prohibited feature branding", async () => {
  const { stdout } = await execFileAsync("rg", [
    "-n",
    "[V]ivid|[v]ivid|[V]IVID",
    ".",
    "-g",
    "!node_modules",
    "-g",
    "!out",
    "-g",
    "!dist",
    "-g",
    "!build",
  ]).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 1) {
      return { stdout: "" };
    }
    throw error;
  });
  expect(stdout).toBe("");
});
