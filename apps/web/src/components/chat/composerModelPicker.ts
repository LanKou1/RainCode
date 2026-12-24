import {
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";

import type { ProviderInstanceEntry } from "../../providerInstances";
import { getDisplayModelName, type ModelEsque } from "./providerIconUtils";
import { type TraitsSelectionInput, useTraitsSelection } from "./TraitsPicker";

// RainCode: what the badge's knob and the panel over the composer share.

export interface PickerModel {
  readonly slug: string;
  readonly label: string;
  readonly isNew: boolean;
  readonly isUnavailable: boolean;
  readonly disabledReason: string | null;
}

export function pickerModelsFor(input: {
  entry: ProviderInstanceEntry;
  options: ReadonlyArray<ModelEsque>;
  activeInstanceId: ProviderInstanceId;
  activeModel: string;
  hiddenSlug?: string | undefined;
  disabledReason: (model: string) => string | null;
}): ReadonlyArray<PickerModel> {
  const isActive = input.entry.instanceId === input.activeInstanceId;
  return input.options
    .filter(
      (option) =>
        option.slug !== input.hiddenSlug &&
        (!option.isLegacy || (isActive && option.slug === input.activeModel)) &&
        (!option.isUnavailable || (isActive && option.slug === input.activeModel)),
    )
    .map((option) => ({
      slug: option.slug,
      label: getDisplayModelName(option),
      isNew: option.badge === "new",
      isUnavailable: option.isUnavailable === true,
      disabledReason: input.disabledReason(option.slug),
    }));
}

/** The effort, speed and Ultracode controls for the current model, shared by the knob and the panel. */
export function usePickerControls(input: TraitsSelectionInput) {
  const traits = useTraitsSelection(input);
  if (traits.modelIsUnavailable) return null;
  const effort =
    traits.selectDescriptors.find(
      (descriptor) => descriptor.id !== "serviceTier" && isReasoningControl(descriptor),
    ) ?? null;
  const speed = traits.selectDescriptors.find((descriptor) => descriptor.id === "serviceTier");
  const fast = traits.booleanDescriptors.find((descriptor) => descriptor.id === "fastMode");
  const ultra = traits.booleanDescriptors.find((descriptor) => descriptor.id === "ultracode");
  const levels = effort ? selectableProviderOptionChoices(effort) : [];
  const value = effort ? traits.selectValue(effort) : null;
  const at = levels.findIndex((level) => level.id === value);
  const locked =
    effort !== null &&
    effort.id === traits.primarySelectDescriptor?.id &&
    traits.ultrathinkInBodyText;

  const speedChoices = speed ? selectableProviderOptionChoices(speed) : [];
  const speedValue = speed ? traits.selectValue(speed) : null;
  const speedIndex = speedChoices.findIndex((choice) => choice.id === speedValue);
  const speedKey = speed
    ? {
        on: speedIndex > 0,
        label: speedChoices[speedIndex]?.label ?? speed.label,
        toggle: () => {
          const next = speedChoices[(speedIndex + 1) % speedChoices.length];
          if (next) traits.changeSelect(speed, next.id);
        },
      }
    : fast
      ? {
          on: fast.currentValue === true,
          label: fast.label,
          toggle: () => traits.changeBoolean(fast.id, fast.currentValue !== true),
        }
      : null;
  const ultraKey = ultra
    ? {
        on: ultra.currentValue === true,
        label: ultra.label,
        toggle: () => traits.changeBoolean(ultra.id, ultra.currentValue !== true),
      }
    : null;
  return {
    effort: effort && levels.length > 0 ? { label: effort.label, levels, at, locked } : null,
    changeEffort: (id: string) => {
      if (effort) traits.changeSelect(effort, id);
    },
    speedKey,
    ultraKey,
  };
}
