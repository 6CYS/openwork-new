import { defineFlow, type FlowContext } from "../runner/flow.ts";
import { loadVoiceoverParagraphs } from "../runner/voiceover.ts";

const FLOW_ID = "dingding-new-session-logo";
const LOGO_SELECTOR = '[data-testid="dingding-new-session-logo"]';
const TITLE = "What do you need done?";

const vo = await loadVoiceoverParagraphs(FLOW_ID);
if (!vo) throw new Error(`Missing approved voice-over script for ${FLOW_ID}.`);

async function setViewport(ctx: FlowContext, width: number): Promise<void> {
  ctx.assert(Boolean(ctx.client), "A browser CDP client is required.");
  await ctx.client?.send("Emulation.setDeviceMetricsOverride", {
    width,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
}

async function openNewSession(ctx: FlowContext): Promise<void> {
  await ctx.waitFor("Boolean(window.__openworkControl)", {
    timeoutMs: 60_000,
    label: "OpenWork control API",
  });
  await ctx.eval(`(() => {
    const hash = location.hash.replace(/^#/, "");
    const segments = hash.split("/").filter(Boolean);
    const workspaceIndex = segments.indexOf("workspace");
    const storedWorkspace = localStorage.getItem("openwork.react.activeWorkspace") || "";
    const workspaceId = (workspaceIndex >= 0 ? segments[workspaceIndex + 1] : "") || storedWorkspace;
    location.hash = workspaceId ? "/workspace/" + workspaceId + "/session" : "/session";
    return location.hash;
  })()`);
  await ctx.waitForText(TITLE, { timeoutMs: 30_000 });
  const closedStaleDialog = await ctx.eval(`(() => {
    const close = document.querySelector('[data-slot="dialog-content"] [data-slot="dialog-close"]');
    if (!(close instanceof HTMLElement)) return false;
    close.click();
    return true;
  })()`);
  if (closedStaleDialog) {
    await ctx.waitFor('!document.querySelector(\'[data-slot="dialog-content"]\')', {
      label: "stale workspace dialog to close",
    });
  }
  await ctx.waitFor(`(() => {
    const image = document.querySelector(${JSON.stringify(LOGO_SELECTOR)});
    return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
  })()`, { timeoutMs: 20_000, label: "Dingding logo image" });
}

export default defineFlow({
  id: FLOW_ID,
  title: "The new-session hero presents Dingding without crowding the task composer",
  kind: "user-facing",
  steps: [
    {
      name: "Dingding leads the new-session page",
      run: async (ctx) => {
        await ctx.prove("The new-session hero centers Dingding above its task title", {
          voiceover: vo[0],
          action: async () => {
            await setViewport(ctx, 1200);
            await openNewSession(ctx);
          },
          assert: async () => {
            const centeredAboveTitle = await ctx.eval(`(() => {
              const image = document.querySelector(${JSON.stringify(LOGO_SELECTOR)});
              const title = [...document.querySelectorAll("h1, h2, h3")].find((entry) => entry.textContent?.trim() === ${JSON.stringify(TITLE)});
              if (!(image instanceof HTMLImageElement) || !(title instanceof HTMLElement)) return false;
              const imageRect = image.getBoundingClientRect();
              const titleRect = title.getBoundingClientRect();
              return Math.abs((imageRect.left + imageRect.right) / 2 - (titleRect.left + titleRect.right) / 2) <= 2
                && imageRect.bottom <= titleRect.top
                && imageRect.width >= 111
                && imageRect.width <= 113;
            })()`);
            ctx.assert(centeredAboveTitle, "Dingding was not centered at the desktop size above the new-session title.");
          },
          screenshot: {
            name: "dingding-new-session-desktop",
            requireText: [TITLE, "Describe it in plain language"],
            rejectText: ["Something went wrong"],
          },
        });
      },
    },
    {
      name: "Dingding preserves the existing composer hierarchy",
      run: async (ctx) => {
        await ctx.prove("The transparent, uncropped mascot remains separate from every interactive control", {
          voiceover: vo[1],
          assert: async () => {
            const transparentAndClear = await ctx.eval(`(() => {
              const image = document.querySelector(${JSON.stringify(LOGO_SELECTOR)});
              const title = [...document.querySelectorAll("h1, h2, h3")].find((entry) => entry.textContent?.trim() === ${JSON.stringify(TITLE)});
              const editor = document.querySelector('[contenteditable="true"][data-lexical-editor="true"]');
              if (!(image instanceof HTMLImageElement) || !(title instanceof HTMLElement) || !(editor instanceof HTMLElement)) return false;
              const canvas = document.createElement("canvas");
              canvas.width = image.naturalWidth;
              canvas.height = image.naturalHeight;
              const context = canvas.getContext("2d", { willReadFrequently: true });
              if (!context) return false;
              context.drawImage(image, 0, 0);
              const corners = [
                context.getImageData(0, 0, 1, 1).data[3],
                context.getImageData(canvas.width - 1, 0, 1, 1).data[3],
                context.getImageData(0, canvas.height - 1, 1, 1).data[3],
                context.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3],
              ];
              const imageRect = image.getBoundingClientRect();
              const titleRect = title.getBoundingClientRect();
              const editorRect = editor.getBoundingClientRect();
              return image.alt === "鼎鼎"
                && image.naturalWidth === image.naturalHeight
                && Math.abs(imageRect.width - imageRect.height) <= 1
                && corners.every((alpha) => alpha === 0)
                && imageRect.bottom <= titleRect.top
                && titleRect.bottom <= editorRect.top;
            })()`);
            ctx.assert(transparentAndClear, "Dingding lost transparency, proportions, or clear separation from the composer.");
            await ctx.expectText("Summarize my week");
          },
          screenshot: {
            name: "dingding-composer-hierarchy",
            requireText: [TITLE, "Summarize my week", "Draft a document"],
            rejectText: ["Something went wrong"],
          },
        });
      },
    },
    {
      name: "Dingding scales down on a narrow window",
      run: async (ctx) => {
        await ctx.prove("The mascot becomes compact while the composer and suggestions remain usable", {
          voiceover: vo[2],
          action: async () => {
            await setViewport(ctx, 390);
            await ctx.waitFor(`(() => {
              const image = document.querySelector(${JSON.stringify(LOGO_SELECTOR)});
              if (!(image instanceof HTMLImageElement)) return false;
              const width = image.getBoundingClientRect().width;
              return width >= 87 && width <= 89;
            })()`, { label: "compact Dingding size" });
          },
          assert: async () => {
            const narrowLayoutFits = await ctx.eval(`(() => {
              const image = document.querySelector(${JSON.stringify(LOGO_SELECTOR)});
              const editor = document.querySelector('[contenteditable="true"][data-lexical-editor="true"]');
              const firstSuggestion = [...document.querySelectorAll("button")].find((entry) => entry.textContent?.includes("Summarize my week"));
              if (!(image instanceof HTMLImageElement) || !(editor instanceof HTMLElement) || !(firstSuggestion instanceof HTMLElement)) return false;
              const imageRect = image.getBoundingClientRect();
              const editorRect = editor.getBoundingClientRect();
              const suggestionRect = firstSuggestion.getBoundingClientRect();
              return imageRect.width >= 87
                && imageRect.width <= 89
                && editorRect.left >= 0
                && editorRect.right <= innerWidth
                && suggestionRect.left >= 0
                && suggestionRect.right <= innerWidth
                && document.documentElement.scrollWidth <= innerWidth;
            })()`);
            ctx.assert(narrowLayoutFits, "The compact new-session layout overflowed or hid an interactive element.");
          },
          screenshot: {
            name: "dingding-new-session-narrow",
            requireText: [TITLE, "Summarize my week"],
            rejectText: ["Something went wrong"],
          },
        });
      },
    },
  ],
});
