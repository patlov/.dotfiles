import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { HostSurfaceBinding } from "@nubl/maestro/pi";
import { createRexDriver, RexSurfaceProvider } from "./rex-surface.ts";
import { assertRexMigration, selectBackend } from "./backend.ts";

const SUPPORTED_HOST_VERSION = "3.12.1";
const STATE = Symbol.for("patlov/pi-terminal-agents/rex-v1");
interface RexState {
  provider: RexSurfaceProvider;
}
const globals = globalThis as typeof globalThis & { [STATE]?: RexState };

export default async function terminalAgents(pi: ExtensionAPI) {
  const agentDir =
    process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
  const require = createRequire(join(agentDir, "npm", "package.json"));
  const root = dirname(require.resolve("pi-herdr-agents/package.json"));
  const version = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  ).version;
  const load = (relative: string) =>
    import(pathToFileURL(join(root, relative)).href);
  if (selectBackend(process.env) === "herdr") {
    const host: { default: (api: ExtensionAPI) => void } = await load(
      "pi-extension/subagents/index.ts",
    );
    host.default(pi);
    return;
  }
  if (version !== SUPPORTED_HOST_VERSION) {
    throw new Error(
      `pi-terminal-agents supports pi-herdr-agents ${SUPPORTED_HOST_VERSION}, found ${version}. Validate the Rex adapter against the new host before enabling it.`,
    );
  }
  if (!process.env.REX_SESSION)
    throw new Error("Start Pi inside Rex before selecting the Rex backend.");
  const previous = (
    globalThis as Record<symbol, { session?: unknown } | undefined>
  )[Symbol.for("pi-subagents/runtime")];
  assertRexMigration(!!globals[STATE], !!previous?.session);
  if (!globals[STATE]) {
    globals[STATE] = {
      provider: new RexSurfaceProvider({
        session: process.env.REX_SESSION,
        block: process.env.REX_BLOCK,
        driver: createRexDriver(process.env.REX_SERVER),
      }),
    };
  }
  const { provider } = globals[STATE]!;
  const hostRequire = createRequire(join(root, "package.json"));
  const { createPiExtension } = await import(
    pathToFileURL(hostRequire.resolve("@nubl/maestro/pi")).href
  );
  const { borderLine, createWidgetController } = await load(
    "pi-extension/subagents/widgets.ts",
  );
  const { registerMessageRenderers } = await load(
    "pi-extension/subagents/renderers.ts",
  );
  const { toolRenderers } = await load(
    "pi-extension/subagents/tool-renderers.ts",
  );
  const rexHostSurface: HostSurfaceBinding = {
    resolve: () => ({ backend: "legacy" }),
    createProvider: () => provider,
    createLaunchProvider: () => provider,
  };
  const wrapped: ExtensionAPI = Object.assign(Object.create(pi), {
    registerTool(tool: Parameters<ExtensionAPI["registerTool"]>[0]) {
      if (tool.name === "worktree_list" || tool.name === "worktree_remove")
        return;
      const definition = { ...tool };
      if (tool.name === "subagent") {
        definition.description = tool.description.replace(
          "Launch a Pi subagent in a legacy Herdr pane or local Core terminal. Managed worktrees require legacy Herdr; Core runs in the background without Desktop Agents tabs or sidebar integration.",
          "Launch a supervised Pi subagent in a Rex tab (or configured split). For isolated reviews, prepare the worktree with the review helper and pass cwd. The managed worktree parameter is unsupported on Rex.",
        );
        if (definition.promptSnippet) {
          definition.promptSnippet = definition.promptSnippet.replace(
            "in Herdr or Core",
            "in a Rex tab",
          );
        }
      } else if (tool.name === "subagent_resume") {
        definition.description = tool.description.replace(
          "in a new legacy Herdr pane or local Core terminal",
          "in a new Rex tab",
        );
        if (definition.promptSnippet) {
          definition.promptSnippet = definition.promptSnippet.replace(
            "in Herdr or Core",
            "in a Rex tab",
          );
        }
      }
      pi.registerTool(definition);
    },
    registerCommand(
      name: Parameters<ExtensionAPI["registerCommand"]>[0],
      command: Parameters<ExtensionAPI["registerCommand"]>[1],
    ) {
      if (name !== "worktree") pi.registerCommand(name, command);
    },
  });
  const extension = createPiExtension({
    hostSurface: rexHostSurface,
    presentation: {
      borderLine,
      createWidgets: createWidgetController,
      registerMessageRenderers,
      toolRenderers,
    },
    childEntryPath: join(root, "maestro/adapters/pi/child/subagent-done.ts"),
    configAssetRoot: root,
  });
  extension(wrapped);

  pi.on("session_shutdown", (event) => {
    if (!["reload", "new", "resume", "fork"].includes(event.reason ?? "quit"))
      delete globals[STATE];
  });
  pi.on("session_start", (_event, ctx) => {
    ctx.ui.setStatus("terminal-agents", "Subagents: Rex");
  });
  if (!process.env.PI_SUBAGENT_ID) {
    pi.registerTool({
      name: "rex_agents_session",
      label: "Rex agents session",
      description:
        "Choose the Rex session for future subagents without moving existing runs or stealing focus. Create one session per review batch, select a full session ID, or restore this Pi terminal's original session. Existing runs remain supervised in their original tabs. This does not launch a reviewer.",
      parameters: Type.Object({
        action: Type.Union([
          Type.Literal("new"),
          Type.Literal("select"),
          Type.Literal("here"),
        ]),
        label: Type.Optional(
          Type.String({
            description: "Name for a new session, e.g. asklio-pr-reviews",
          }),
        ),
        sessionId: Type.Optional(
          Type.String({ description: "Full Rex session ID for select" }),
        ),
      }),
      async execute(_id, params, _signal, _update, ctx) {
        let sessionId: string;
        if (params.action === "new") {
          if (!params.label?.trim())
            throw new Error("Provide a label for the new Rex session.");
          sessionId = provider.createSession(params.label, ctx.cwd);
        } else if (params.action === "select") {
          if (!params.sessionId)
            throw new Error("Provide the full Rex sessionId to select.");
          sessionId = provider.selectSession(params.sessionId);
        } else sessionId = provider.useOriginSession();
        return {
          content: [
            {
              type: "text",
              text: `Future Rex subagents will open in ${sessionId}. Existing runs are unchanged.`,
            },
          ],
          details: { backend: "rex", sessionId },
        };
      },
    });
    pi.registerCommand("rex-agents", {
      description:
        "Rex subagent destination: /rex-agents, /rex-agents new LABEL, /rex-agents here, or /rex-agents select SESSION_ID",
      async handler(args, ctx) {
        const text = args.trim();
        try {
          if (text === "here") provider.useOriginSession();
          else if (text.startsWith("new "))
            provider.createSession(text.slice(4).trim(), ctx.cwd);
          else if (text.startsWith("select "))
            provider.selectSession(text.slice(7).trim());
          else if (text)
            throw new Error(
              "Usage: /rex-agents [new LABEL | here | select SESSION_ID]",
            );
          ctx.ui.notify(
            `Rex subagents destination: ${provider.sessionId}`,
            "info",
          );
        } catch (error) {
          ctx.ui.notify(
            error instanceof Error ? error.message : String(error),
            "error",
          );
        }
      },
    });
  }
}
