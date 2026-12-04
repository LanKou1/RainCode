import {
  ANTIGRAVITY_DEFAULT_MODEL,
  type ProviderInstanceId,
  type EnvironmentId,
  type ProviderDriverKind,
  type ResolvedKeybindingsConfig,
} from "@t3tools/contracts";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { ContextWindowDetails } from "./ThreadDetailsUsage";
import { RegistryContext } from "@effect/atom-react";
import { T, useGT } from "gt-react";
import {
  createContext,
  memo,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Badge } from "../ui/badge";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { cn } from "~/lib/utils";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { ModelPickerContent, resolveModelPickerSelectedModel } from "./ModelPickerContent";
import { retainedModelWhileProviderLocked } from "./ProviderModelPicker.logic";
import { ChatGptSharingControl } from "./ChatGptSharingControl";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { ComposerModelBadge } from "./ComposerModelBadge";
import { badgeModelName } from "./ComposerModelBadge.logic";
import { ModelEsque, getDisplayModelName, getTriggerDisplayModelName } from "./providerIconUtils";
import {
  isProviderInstancePickerVisible,
  shouldShowInstanceBadge,
  type ProviderInstanceEntry,
} from "../../providerInstances";
import { ComposerModelFanPopup, fanModelsFor } from "./ComposerModelFan";
import { ComposerModelKnob } from "./ComposerModelKnob";
import { ComposerModelPanelPopup } from "./ComposerModelPanel";
import type { TraitsSelectionInput } from "./TraitsPicker";
import { ComposerControl, type ComposerControlSize } from "./ComposerControl";
import { takeOpenTarget, useComposerMenuProps } from "./composerEventScope";
import { shortcutLabelForCommand } from "../../keybindings";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

// ponytail: a localStorage switch while both designs are being tried; drop the loser.
function composerPickerStyle(): "panel" | "dial" {
  try {
    return localStorage.getItem("raincode:model-picker") === "dial" ? "dial" : "panel";
  } catch {
    return "panel";
  }
}

/** Holds the page still behind the open picker; its lifetime is the popup element's. */
function lockBackgroundScroll(popup: HTMLElement | null) {
  if (!popup) return;
  const { documentElement, body } = document;
  const previousDocumentOverscrollBehavior = documentElement.style.overscrollBehavior;
  const previousBodyOverflow = body.style.overflow;
  const previousBodyPaddingRight = body.style.paddingRight;
  const scrollbarWidth = window.innerWidth - documentElement.clientWidth;

  documentElement.style.overscrollBehavior = "contain";
  body.style.overflow = "hidden";
  if (scrollbarWidth > 0) {
    body.style.paddingRight = `${scrollbarWidth}px`;
  }

  const shouldAllowOverlayScroll = (target: EventTarget | null) => {
    return (
      target instanceof Element &&
      target.closest(
        "[data-model-picker-content], [data-model-picker-effort], [data-model-picker-option-menu]",
      )
    );
  };
  const preventBackgroundWheel = (event: WheelEvent) => {
    if (shouldAllowOverlayScroll(event.target)) {
      return;
    }
    event.preventDefault();
  };
  const preventBackgroundTouchMove = (event: TouchEvent) => {
    if (shouldAllowOverlayScroll(event.target)) {
      return;
    }
    event.preventDefault();
  };

  document.addEventListener("wheel", preventBackgroundWheel, { capture: true, passive: false });
  document.addEventListener("touchmove", preventBackgroundTouchMove, {
    capture: true,
    passive: false,
  });

  return () => {
    document.removeEventListener("wheel", preventBackgroundWheel, { capture: true });
    document.removeEventListener("touchmove", preventBackgroundTouchMove, { capture: true });
    documentElement.style.overscrollBehavior = previousDocumentOverscrollBehavior;
    body.style.overflow = previousBodyOverflow;
    body.style.paddingRight = previousBodyPaddingRight;
  };
}

/** What a docked effort column needs from its picker: the model it serves. */
export const DockedPickerContext = createContext<{ modelLabel: string }>({ modelLabel: "" });

export const ProviderModelPicker = memo(function ProviderModelPicker(props: {
  environmentId: EnvironmentId | null;
  workspaceCwd?: string | null;
  activeInstanceId: ProviderInstanceId;
  model: string;
  selectedModels?: ReadonlyArray<{ instanceId: ProviderInstanceId; model: string }>;
  onToggleModel?: (instanceId: ProviderInstanceId, model: string) => void;
  lockedProvider: ProviderDriverKind | null;
  lockedContinuationGroupKey?: string | null;
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  keybindings?: ResolvedKeybindingsConfig;
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<ModelEsque>>;
  activeProviderIconClassName?: string;
  instanceIndicatorBackground?: string;
  size?: ComposerControlSize;
  compact?: boolean;
  isComposerOwned?: boolean;
  disabled?: boolean;
  terminalOpen?: boolean;
  open?: boolean;
  popupAlign?: "start" | "end";
  triggerClassName?: string;
  triggerLabel?: string;
  triggerAriaLabel?: string;
  onOpenChange?: (open: boolean) => void;
  onOpenProviderSetup?: (instanceId: ProviderInstanceId) => void;
  getModelDisabledReason?: (instanceId: ProviderInstanceId, model: string) => string | null;
  onInstanceModelChange: (instanceId: ProviderInstanceId, model: string) => void;
  /** Shown after the model name inside the same trigger, such as the effort level. */
  triggerSuffix?: ReactNode;
  /** Names the suffix for the tooltip and screen readers. */
  triggerDetail?: string | null;
  /** Composer shortcuts this trigger answers besides the picker's own. */
  triggerShortcuts?: string;
  /**
   * Docks an effort column beside the list and a footer under both. The popup then stays open
   * until Escape or an outside press, and picking a model moves focus to its levels.
   */
  effortColumn?: ReactNode;
  footer?: ReactNode;
  /** Permissions on its own, for the composer panel, which has its own effort and speed controls. */
  permissions?: ReactNode;
  /** Draws the trigger as the composer's model badge instead of an icon and a label. */
  badge?: {
    effort: { count: number; filled: number } | null;
    contextWindow: ContextWindowSnapshot | null;
    contextWarningPercent: number;
    preview: boolean;
    /** The model's traits, for the fan's effort dots and speed keys. */
    traits: TraitsSelectionInput | null;
  };
}) {
  const composerFloatingLayerProps = useComposerMenuProps();
  const [uncontrolledIsMenuOpen, setUncontrolledIsMenuOpen] = useState(false);
  const isMenuOpen = props.open ?? uncontrolledIsMenuOpen;
  const registry = useContext(RegistryContext);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const refreshModelCatalog = useEffectEvent(() => {
    const environmentId = props.environmentId;
    if (environmentId === null) return;
    // An older server drops the field and probes every provider.
    const config = registry.get(serverEnvironment.configValueAtom(environmentId));
    if (config?.environment.capabilities.modelCatalogRefresh !== true) return;
    void refreshProviders({ environmentId, input: { modelCatalogOnly: true } });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the server for newly released models on every open; a parent, a keybinding or the palette can open the picker, so no one handler sees them all
  useEffect(() => {
    if (isMenuOpen) refreshModelCatalog();
  }, [isMenuOpen]);
  const gt = useGT();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The badge stays away from when the panel opens until it has folded back into the corner.
  const [panelSettled, setPanelSettled] = useState(true);
  const [knobHeld, setKnobHeld] = useState(false);
  const popupRef = useRef<HTMLDivElement | null>(null);
  // Touch opens on the popup itself so the on-screen keyboard stays down until the search is tapped.
  const isCoarsePointer = useMediaQuery({ pointer: "coarse" });
  const size = props.size ?? "sm";
  const docked = props.effortColumn !== undefined;

  const activeEntry =
    props.instanceEntries.find((entry) => entry.instanceId === props.activeInstanceId) ?? null;

  const activeInstanceId = props.activeInstanceId;
  const selectedInstanceOptions = props.modelOptionsByInstance.get(activeInstanceId) ?? [];
  const selectedModel =
    resolveModelPickerSelectedModel({
      driverKind: activeEntry?.driverKind,
      model: props.model,
      options: selectedInstanceOptions,
    }) ??
    retainedModelWhileProviderLocked(activeEntry, props.model) ??
    (activeEntry?.driverKind === "opencode" || activeEntry?.driverKind === "antigravity"
      ? undefined
      : selectedInstanceOptions[0]);
  const triggerTitle = selectedModel
    ? getTriggerDisplayModelName(selectedModel, activeEntry?.driverKind)
    : props.model === ANTIGRAVITY_DEFAULT_MODEL
      ? gt("Choose model")
      : props.model || gt("Choose model");
  const withUnavailable = (model: string, isUnavailable: boolean | undefined) =>
    isUnavailable ? gt("{model} (Unavailable)", { model }) : model;
  const triggerLabel = selectedModel
    ? withUnavailable(getDisplayModelName(selectedModel), selectedModel.isUnavailable)
    : triggerTitle;
  const showInstanceBadge =
    activeEntry !== null && shouldShowInstanceBadge(activeEntry, props.instanceEntries);

  const setIsMenuOpen = (open: boolean) => {
    props.onOpenChange?.(open);
    if (props.open === undefined) {
      setUncontrolledIsMenuOpen(open);
    }
  };

  /**
   * Focuses the selected reasoning level, else the first level. With `rows: "any"` it falls back
   * to the column's first enabled option. False when nothing took focus.
   */
  const focusEffort = (rows: "levels" | "any") => {
    const column = popupRef.current?.querySelector("[data-model-picker-effort]");
    const level =
      column?.querySelector<HTMLElement>(
        '[data-effort-level][aria-checked="true"]:not(:disabled)',
      ) ?? column?.querySelector<HTMLElement>("[data-effort-level]:not(:disabled)");
    // No aria-checked here: an On switch is checked but is not where focus belongs.
    const row =
      level ??
      (rows === "any"
        ? column?.querySelector<HTMLElement>("[data-effort-row]:not(:disabled)")
        : null);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
    return row != null;
  };
  const openTarget = (target: "effort" | "permissions") => {
    if (target === "effort") {
      focusEffort("any");
      return;
    }
    popupRef.current
      ?.querySelector<HTMLButtonElement>("[data-composer-permissions-trigger]")
      ?.click();
  };

  const handleInstanceModelChange = (instanceId: ProviderInstanceId, model: string) => {
    if (props.disabled) return;
    props.onInstanceModelChange(instanceId, model);
    if (!docked) {
      setIsMenuOpen(false);
      return;
    }
    // The column renders the new model's levels on commit.
    window.requestAnimationFrame(() => focusEffort("levels"));
  };

  const shortcutLabel = props.keybindings
    ? shortcutLabelForCommand(props.keybindings, "modelPicker.toggle")
    : null;
  const selectedEntries = props.selectedModels?.map((selection) => {
    const entry = props.instanceEntries.find(
      (candidate) => candidate.instanceId === selection.instanceId,
    );
    const model = resolveModelPickerSelectedModel({
      driverKind: entry?.driverKind,
      model: selection.model,
      options: props.modelOptionsByInstance.get(selection.instanceId) ?? [],
    });
    return {
      ...selection,
      entry,
      label: model
        ? withUnavailable(getTriggerDisplayModelName(model, entry?.driverKind), model.isUnavailable)
        : selection.model,
      fullLabel: model
        ? withUnavailable(getDisplayModelName(model), model.isUnavailable)
        : selection.model,
    };
  });
  const multipleLabel = selectedEntries
    ? selectedEntries.length === 0
      ? gt("Choose models")
      : selectedEntries.length > 2
        ? gt("{count, plural, one {{models}, {count} more} other {{models}, {count} more}}", {
            models: selectedEntries
              .slice(0, 2)
              .map((selection) => selection.label)
              .join(", "),
            count: selectedEntries.length - 2,
          })
        : selectedEntries.map((selection) => selection.label).join(", ")
    : undefined;
  const allModelNames = selectedEntries
    ? selectedEntries.map((selection) => selection.fullLabel).join(", ") || gt("Choose models")
    : undefined;
  const triggerTooltipContent = [
    props.triggerLabel ?? allModelNames ?? triggerLabel,
    props.triggerDetail,
    shortcutLabel,
  ]
    .filter(Boolean)
    .join(" · ");

  const triggerText = props.triggerLabel ?? multipleLabel ?? triggerTitle;
  const showBadge =
    props.badge !== undefined &&
    activeEntry !== null &&
    selectedEntries === undefined &&
    props.triggerLabel === undefined;
  const triggerTextProps = {
    className: cn(
      "min-w-0 flex-1 overflow-hidden truncate",
      // Long names such as "Fusion (Claude Opus 5.5 Medium + SWE-2 High)" would push the composer.
      props.isComposerOwned && "max-w-56",
    ),
    "data-chat-provider-model-picker-label": "true",
  } as const;

  const picker = (
    <ModelPickerContent
      searchInputRef={searchInputRef}
      environmentId={props.environmentId}
      workspaceCwd={props.workspaceCwd ?? null}
      activeInstanceId={activeInstanceId}
      model={props.model}
      {...(props.selectedModels !== undefined ? { selectedModels: props.selectedModels } : {})}
      {...(props.onToggleModel
        ? {
            onToggleModel: (instanceId: ProviderInstanceId, model: string) => {
              if (!props.disabled) props.onToggleModel?.(instanceId, model);
            },
          }
        : {})}
      lockedProvider={props.lockedProvider}
      lockedContinuationGroupKey={props.lockedContinuationGroupKey ?? null}
      instanceEntries={props.instanceEntries}
      {...(props.keybindings ? { keybindings: props.keybindings } : {})}
      modelOptionsByInstance={props.modelOptionsByInstance}
      terminalOpen={props.terminalOpen ?? false}
      onRequestClose={() => setIsMenuOpen(false)}
      {...(props.onOpenProviderSetup ? { onOpenProviderSetup: props.onOpenProviderSetup } : {})}
      getModelDisabledReason={(instanceId, model) =>
        props.disabled
          ? gt("Model picker is disabled")
          : (props.getModelDisabledReason?.(instanceId, model) ?? null)
      }
      onInstanceModelChange={handleInstanceModelChange}
      {...(docked
        ? {
            docked,
            onFocusEffort: () => void focusEffort("any"),
            // Inside the fixed height, so switching to or from a ChatGPT plan never resizes it.
            ...(props.selectedModels === undefined
              ? { listFooter: <ChatGptSharingControl provider={activeEntry?.snapshot ?? null} /> }
              : {}),
          }
        : {})}
    />
  );

  return (
    <Popover
      open={isMenuOpen}
      onOpenChange={(open) => {
        if (props.disabled) {
          setIsMenuOpen(false);
          return;
        }
        setIsMenuOpen(open);
      }}
      onOpenChangeComplete={(open) => {
        setPanelSettled(!open);
        const target = takeOpenTarget(triggerRef.current);
        if (open && docked && target) openTarget(target);
      }}
    >
      <PopoverTrigger
        render={
          <ComposerControl
            ref={triggerRef}
            aria-label={[
              props.triggerAriaLabel ?? props.triggerLabel ?? allModelNames ?? triggerLabel,
              props.triggerDetail,
            ]
              .filter(Boolean)
              .join(", ")}
            size={size}
            data-chat-provider-model-picker="true"
            data-panel-away={
              showBadge && composerPickerStyle() === "panel" && (isMenuOpen || !panelSettled)
                ? ""
                : undefined
            }
            data-composer-shortcut={props.triggerShortcuts}
            onClick={(event) => {
              if (!isMenuOpen || !docked) return;
              const target = takeOpenTarget(triggerRef.current);
              if (!target) return;
              // A shortcut aimed at the open picker moves within it instead of closing it.
              (
                event as typeof event & { preventBaseUIHandler?: () => void }
              ).preventBaseUIHandler?.();
              openTarget(target);
            }}
            className={cn(
              "min-w-0 shrink justify-between whitespace-nowrap",
              props.compact
                ? "max-w-42 shrink-0"
                : !props.isComposerOwned && "max-w-48 sm:max-w-56",
              props.triggerClassName,
              // The badge rises out of the footer row; the button keeps the row's height. The
              // control's side margin on SVGs would shift the ring and name off the logo.
              showBadge &&
                "min-w-0 overflow-visible px-0 hover:bg-transparent data-pressed:bg-transparent data-popup-open:bg-transparent [&_svg]:mx-0",
            )}
            disabled={props.disabled}
          />
        }
      >
        {showBadge && activeEntry && props.badge ? (
          <SharedTooltipTrigger
            render={<span className="-mt-2.5 flex translate-y-1.25 items-end" />}
            disabled={isMenuOpen || knobHeld || !props.badge.contextWindow}
            label={
              props.badge.contextWindow ? (
                <span className="flex flex-col gap-0.5">
                  <ContextWindowDetails usage={props.badge.contextWindow} />
                </span>
              ) : null
            }
          >
            <ComposerModelKnob
              traits={props.badge.traits}
              models={fanModelsFor({
                entry: activeEntry,
                options: props.modelOptionsByInstance.get(activeEntry.instanceId) ?? [],
                activeInstanceId,
                activeModel: selectedModel?.slug ?? props.model,
                hiddenSlug:
                  activeEntry.driverKind === "antigravity" ? ANTIGRAVITY_DEFAULT_MODEL : undefined,
                disabledReason: (model) =>
                  props.disabled
                    ? gt("Model picker is disabled")
                    : (props.getModelDisabledReason?.(activeEntry.instanceId, model) ?? null),
              })}
              activeModel={selectedModel?.slug ?? props.model}
              providerName={activeEntry.displayName}
              logo={
                <ProviderInstanceIcon
                  driverKind={activeEntry.driverKind}
                  displayName={activeEntry.displayName}
                  accentColor={activeEntry.accentColor}
                  acpRegistryAgentId={activeEntry.acpRegistryAgentId}
                  acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
                  className="size-5"
                  iconClassName="size-5"
                />
              }
              onHoldChange={setKnobHeld}
              contextWindow={props.badge.contextWindow}
              contextWarningPercent={props.badge.contextWarningPercent}
              onPickModel={(slug) => {
                if (!props.disabled) props.onInstanceModelChange(activeInstanceId, slug);
              }}
            >
              <ComposerModelBadge
                driverKind={activeEntry.driverKind}
                displayName={activeEntry.displayName}
                accentColor={activeEntry.accentColor}
                acpRegistryAgentId={activeEntry.acpRegistryAgentId}
                acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
                name={
                  selectedModel
                    ? badgeModelName(triggerTitle, getDisplayModelName(selectedModel))
                    : triggerTitle
                }
                modelKey={`${activeInstanceId}:${selectedModel?.slug ?? props.model}`}
                effort={props.badge.effort}
                contextUsedPercent={props.badge.contextWindow?.usedPercentage ?? null}
                contextWarningPercent={props.badge.contextWarningPercent}
                preview={props.badge.preview}
              />
            </ComposerModelKnob>
          </SharedTooltipTrigger>
        ) : (
          <span
            className={cn("flex min-w-0 flex-1 items-center", size === "xs" ? "gap-1" : "gap-1.5")}
          >
            {selectedEntries && props.triggerLabel === undefined ? (
              <span
                data-chat-provider-model-picker-icon
                className="flex shrink-0 items-center -space-x-1"
                aria-hidden="true"
              >
                {selectedEntries
                  .slice(0, 3)
                  .map((selection) =>
                    selection.entry ? (
                      <ProviderInstanceIcon
                        key={`${selection.instanceId}:${selection.model}`}
                        driverKind={selection.entry.driverKind}
                        displayName={selection.entry.displayName}
                        accentColor={selection.entry.accentColor}
                        acpRegistryAgentId={selection.entry.acpRegistryAgentId}
                        acpRegistryIconUrl={selection.entry.acpRegistryIconUrl}
                        className="size-4 rounded-full bg-(--chat-composer-glass-surface,var(--background)) ring-2 ring-(--chat-composer-glass-surface,var(--background))"
                        iconClassName="size-4"
                      />
                    ) : null,
                  )}
                {selectedEntries.length > 3 ? (
                  <span className="relative z-30 flex size-4 items-center justify-center rounded-full bg-(--chat-composer-glass-surface,var(--background)) text-3xs ring-2 ring-(--chat-composer-glass-surface,var(--background))">
                    +{selectedEntries.length - 3}
                  </span>
                ) : null}
              </span>
            ) : activeEntry && props.triggerLabel === undefined ? (
              // Narrow compacted composers hide the provider icon before truncating the name.
              <span data-chat-provider-model-picker-icon className="contents">
                <ProviderInstanceIcon
                  driverKind={activeEntry.driverKind}
                  displayName={activeEntry.displayName}
                  accentColor={activeEntry.accentColor}
                  acpRegistryAgentId={activeEntry.acpRegistryAgentId}
                  acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
                  showBadge={showInstanceBadge}
                  className="size-4"
                  iconClassName={cn("size-4", props.activeProviderIconClassName)}
                  indicatorBackground={props.instanceIndicatorBackground ?? "var(--contrast-input)"}
                  badgeClassName={cn(
                    "right-[-0.125rem] bottom-[-0.125rem] h-3 min-w-3 px-0.5 text-5xs",
                    size === "xs" && "shadow-none",
                  )}
                />
              </span>
            ) : null}
            {props.isComposerOwned ? (
              <span {...triggerTextProps}>{triggerText}</span>
            ) : (
              <SharedTooltipTrigger
                render={<span {...triggerTextProps} />}
                label={triggerTooltipContent}
              >
                {triggerText}
              </SharedTooltipTrigger>
            )}
            {props.triggerSuffix}
            {selectedModel?.isUnavailable &&
            !selectedEntries &&
            props.triggerLabel === undefined ? (
              <Badge variant="outline" size="sm">
                <T context="badge on a model that cannot be selected">Unavailable</T>
              </Badge>
            ) : null}
          </span>
        )}
      </PopoverTrigger>
      {showBadge && props.badge ? (
        composerPickerStyle() === "panel" ? (
          <ComposerModelPanelPopup
            popupRef={popupRef}
            triggerRef={triggerRef}
            footer={props.permissions}
            layerProps={props.isComposerOwned ? composerFloatingLayerProps : {}}
            providers={props.instanceEntries.filter(
              (entry) =>
                isProviderInstancePickerVisible(entry) &&
                (props.lockedProvider === null ||
                  (entry.driverKind === props.lockedProvider &&
                    (!props.lockedContinuationGroupKey ||
                      entry.continuationGroupKey === props.lockedContinuationGroupKey))),
            )}
            modelsFor={(entry) =>
              fanModelsFor({
                entry,
                options: props.modelOptionsByInstance.get(entry.instanceId) ?? [],
                activeInstanceId,
                activeModel: selectedModel?.slug ?? props.model,
                hiddenSlug:
                  entry.driverKind === "antigravity" ? ANTIGRAVITY_DEFAULT_MODEL : undefined,
                disabledReason: (model) =>
                  props.disabled
                    ? gt("Model picker is disabled")
                    : (props.getModelDisabledReason?.(entry.instanceId, model) ?? null),
              })
            }
            activeInstanceId={activeInstanceId}
            activeModel={selectedModel?.slug ?? props.model}
            onPick={(instanceId, model, close) => {
              if (props.disabled) return;
              props.onInstanceModelChange(instanceId, model);
              if (close) setIsMenuOpen(false);
            }}
            onOpenProviderSetup={
              props.onOpenProviderSetup
                ? (instanceId) => {
                    setIsMenuOpen(false);
                    props.onOpenProviderSetup?.(instanceId);
                  }
                : undefined
            }
            contextWindow={props.badge.contextWindow}
            contextWarningPercent={props.badge.contextWarningPercent}
            traits={props.badge.traits}
          />
        ) : (
          <ComposerModelFanPopup
            triggerRef={triggerRef}
            layerProps={props.isComposerOwned ? composerFloatingLayerProps : {}}
            providers={props.instanceEntries.filter(
              (entry) =>
                isProviderInstancePickerVisible(entry) &&
                (props.lockedProvider === null ||
                  (entry.driverKind === props.lockedProvider &&
                    (!props.lockedContinuationGroupKey ||
                      entry.continuationGroupKey === props.lockedContinuationGroupKey))),
            )}
            modelsFor={(entry) =>
              fanModelsFor({
                entry,
                options: props.modelOptionsByInstance.get(entry.instanceId) ?? [],
                activeInstanceId,
                activeModel: selectedModel?.slug ?? props.model,
                hiddenSlug:
                  entry.driverKind === "antigravity" ? ANTIGRAVITY_DEFAULT_MODEL : undefined,
                disabledReason: (model) =>
                  props.disabled
                    ? gt("Model picker is disabled")
                    : (props.getModelDisabledReason?.(entry.instanceId, model) ?? null),
              })
            }
            activeInstanceId={activeInstanceId}
            activeModel={selectedModel?.slug ?? props.model}
            onPick={(instanceId, model, close) => {
              if (props.disabled) return;
              props.onInstanceModelChange(instanceId, model);
              if (close) setIsMenuOpen(false);
            }}
            onOpenProviderSetup={
              props.onOpenProviderSetup
                ? (instanceId) => {
                    setIsMenuOpen(false);
                    props.onOpenProviderSetup?.(instanceId);
                  }
                : undefined
            }
            contextWindow={props.badge.contextWindow}
            contextWarningPercent={props.badge.contextWarningPercent}
            traits={props.badge.traits}
            lockScroll={lockBackgroundScroll}
          />
        )
      ) : (
        <PopoverPopup
          {...(props.isComposerOwned ? composerFloatingLayerProps : {})}
          ref={(popup) => {
            popupRef.current = popup;
            const unlock = lockBackgroundScroll(popup);
            return () => {
              popupRef.current = null;
              unlock?.();
            };
          }}
          initialFocus={isCoarsePointer ? popupRef : searchInputRef}
          align={props.popupAlign ?? "start"}
          // Docked, the popup opens above the composer and slides over it when that space is short,
          // so a short window gets its full height (Floating UI sizes to the viewport) instead of a sliver.
          {...(docked
            ? {
                side: "top" as const,
                collisionAvoidance: { side: "shift", align: "shift" } as const,
              }
            : {})}
          className="before:hidden"
          padding="none"
          touchBackdrop
        >
          {props.effortColumn ? (
            <DockedPickerContext value={{ modelLabel: triggerTitle }}>
              <div className="flex max-h-(--available-height) flex-col">
                {/* One fixed height, so a model with more options never resizes the popup. Short
                    windows shrink it and keep the footer. */}
                <div className="flex h-86.5 min-h-0 max-sm:h-auto max-sm:flex-col">
                  {picker}
                  <div
                    data-model-picker-effort
                    className="flex min-h-0 w-48 flex-col sm:shrink-0 border-l border-border/70 bg-muted/40 max-sm:h-64 max-sm:w-full max-sm:border-t max-sm:border-l-0"
                    onKeyDown={(event) => {
                      if (
                        event.key !== "ArrowLeft" ||
                        event.altKey ||
                        event.ctrlKey ||
                        event.metaKey
                      )
                        return;
                      event.preventDefault();
                      event.stopPropagation();
                      searchInputRef.current?.focus();
                    }}
                  >
                    {props.effortColumn}
                  </div>
                </div>
                {props.footer}
              </div>
            </DockedPickerContext>
          ) : (
            picker
          )}
          {props.selectedModels === undefined && !docked ? (
            <ChatGptSharingControl provider={activeEntry?.snapshot ?? null} />
          ) : null}
        </PopoverPopup>
      )}
    </Popover>
  );
});
