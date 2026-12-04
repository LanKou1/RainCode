import { describe, expect, it } from "vite-plus/test";

import type { ProviderInstanceEntry } from "../../providerInstances";
import type { PickerModel } from "./composerModelPicker";
import { searchPanelRows } from "./ComposerModelPanel.logic";

const model = (slug: string, label: string): PickerModel => ({
  slug,
  label,
  isNew: false,
  isUnavailable: false,
  disabledReason: null,
});
const claude = { instanceId: "claude", displayName: "Claude" } as unknown as ProviderInstanceEntry;
const codex = { instanceId: "codex", displayName: "Codex" } as unknown as ProviderInstanceEntry;
const catalog = [
  {
    entry: claude,
    models: [model("opus", "Claude Opus 5.5"), model("sonnet", "Claude Sonnet 5.5")],
  },
  { entry: codex, models: [model("gpt-6", "GPT-6 Astra")] },
];
const labels = (query: string) =>
  searchPanelRows(query, catalog, () => false).map((row) => row.model.label);

describe("searchPanelRows", () => {
  it("matches across providers, ignoring case", () => {
    expect(labels("SON")).toEqual(["Claude Sonnet 5.5"]);
    expect(labels("5")).toEqual(["Claude Opus 5.5", "Claude Sonnet 5.5"]);
  });

  it("needs every word, and counts the provider's name", () => {
    expect(labels("codex astra")).toEqual(["GPT-6 Astra"]);
    expect(labels("claude astra")).toEqual([]);
  });

  it("marks the current model", () => {
    const rows = searchPanelRows("opus", catalog, (_, m) => m.slug === "opus");
    expect(rows.map((row) => row.current)).toEqual([true]);
  });
});
