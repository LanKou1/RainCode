import type { ProviderInstanceEntry } from "../../providerInstances";
import type { PickerModel } from "./composerModelPicker";

export interface PanelRow {
  readonly entry: ProviderInstanceEntry;
  readonly model: PickerModel;
  readonly current: boolean;
}

/** Rows whose provider and model name hold every word typed, in picker order. */
export function searchPanelRows(
  query: string,
  providers: ReadonlyArray<{ entry: ProviderInstanceEntry; models: ReadonlyArray<PickerModel> }>,
  isCurrent: (entry: ProviderInstanceEntry, model: PickerModel) => boolean,
): PanelRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return providers.flatMap(({ entry, models }) =>
    models
      .filter((model) => {
        const haystack = `${entry.displayName} ${model.label} ${model.slug}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .map((model) => ({ entry, model, current: isCurrent(entry, model) })),
  );
}
