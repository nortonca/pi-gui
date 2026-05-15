import { access, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  desktopShortcut,
  launchDesktop,
  makeUserDataDir,
  makeWorkspace,
  seedAgentDir,
  startThreadFromSurface,
} from "../helpers/electron-app";

test("empty user data bootstraps an app-owned Pi runtime and shows provider setup", async () => {
  test.setTimeout(60_000);
  const userDataDir = await makeUserDataDir();
  const runtimeDir = join(userDataDir, "runtime");
  const harness = await launchDesktop(userDataDir, {
    agentDir: runtimeDir,
    scrubProviderEnv: true,
    testMode: "background",
  });

  try {
    const window = await harness.firstWindow();
    await expect(window.getByTestId("empty-state")).toContainText("Bundled Pi runtime ready");

    await expectRuntimeBootstrap(runtimeDir);
    const settings = JSON.parse(await readFile(join(runtimeDir, "settings.json"), "utf8")) as Record<string, unknown>;
    expect(settings).toMatchObject({
      defaultThinkingLevel: "medium",
      enableSkillCommands: true,
    });
    expect(settings.defaultProvider).toBeUndefined();
    expect(settings.defaultModel).toBeUndefined();
  } finally {
    await harness.close();
  }
});

test("saving an API key writes to the app runtime auth file and enables models", async () => {
  test.setTimeout(60_000);
  const userDataDir = await makeUserDataDir();
  const runtimeDir = join(userDataDir, "runtime");
  const workspacePath = await makeWorkspace("bundled-runtime-provider-workspace");
  const harness = await launchDesktop(userDataDir, {
    agentDir: runtimeDir,
    initialWorkspaces: [workspacePath],
    scrubProviderEnv: true,
    testMode: "background",
  });

  try {
    const window = await harness.firstWindow();
    await window.keyboard.press(desktopShortcut(","));
    await window.getByRole("button", { name: "Providers", exact: true }).click();

    const setupSection = window.locator(".settings-section", {
      has: window.locator(".settings-section__title", { hasText: "Setup" }),
    });
    const openAiRow = setupSection.locator(".settings-row", {
      has: window.locator(".settings-row__title", { hasText: /^openai$/ }),
    });
    await openAiRow.getByRole("button", { name: "Set API key" }).click();
    const dialog = window.getByTestId("provider-api-key-dialog");
    await dialog.getByLabel("openai API key").fill("test-openai-key");
    await dialog.getByRole("button", { name: "Set API key" }).click();
    await expect(dialog).toHaveCount(0);

    const auth = JSON.parse(await readFile(join(runtimeDir, "auth.json"), "utf8")) as {
      openai?: { key?: string };
    };
    expect(auth.openai?.key).toBe("test-openai-key");

    await window.getByRole("button", { name: "Models", exact: true }).click();
    await expect(window.locator(".settings-section", { hasText: "Enabled models" })).toContainText("openai/gpt-5");
  } finally {
    await harness.close();
  }
});

test("new sessions are stored under the app runtime session directory", async () => {
  test.setTimeout(60_000);
  const userDataDir = await makeUserDataDir();
  const runtimeDir = join(userDataDir, "runtime");
  const workspacePath = await makeWorkspace("bundled-runtime-session-workspace");
  await seedAgentDir(runtimeDir);
  const harness = await launchDesktop(userDataDir, {
    agentDir: runtimeDir,
    initialWorkspaces: [workspacePath],
    testMode: "background",
  });

  try {
    const window = await harness.firstWindow();
    await startThreadFromSurface(window, {
      prompt: "Store this session in the bundled runtime",
    });

    await expect
      .poll(() => countFiles(join(runtimeDir, "sessions")), { timeout: 15_000 })
      .toBeGreaterThan(0);
  } finally {
    await harness.close();
  }
});

async function expectRuntimeBootstrap(runtimeDir: string): Promise<void> {
  for (const entry of ["auth.json", "settings.json", "runtime-state.json", "sessions", "skills", "extensions", "prompts", "themes"]) {
    await access(join(runtimeDir, entry));
  }
}

async function countFiles(root: string): Promise<number> {
  const entries = await readdir(root, { withFileTypes: true });
  const nestedCounts = await Promise.all(
    entries.map((entry) => {
      const entryPath = join(root, entry.name);
      return entry.isDirectory() ? countFiles(entryPath) : Promise.resolve(1);
    }),
  );
  return nestedCounts.reduce((sum, count) => sum + count, 0);
}
