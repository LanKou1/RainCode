import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { useGT } from "gt-react";
import { SearchIcon, WorkflowIcon, ZapIcon } from "lucide-react";
import {
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatContextWindowTokens } from "~/lib/contextWindow";
import { useOwnerWindow } from "../../lib/ownerWindow";
import { registerModelPickerContent } from "../../modelPickerVisibility";
import { OpenPopupRegistration } from "../ui/open-popups";
import { isProviderInstancePickerReady, type ProviderInstanceEntry } from "../../providerInstances";
import { contextHeat } from "./ComposerModelBadge.logic";
import { type PanelRow, searchPanelRows } from "./ComposerModelPanel.logic";
import { type PickerModel, usePickerControls } from "./composerModelPicker";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import type { TraitsSelectionInput } from "./TraitsPicker";

const ROW = 32;
const TABS_H = 48;
const SEARCH_H = 34;
const FOOTER_H = 44;
const LIST_PAD = 8;
/** The list fits the provider in use when the panel opens, within these bounds, and holds that height while open. */
const MIN_ROWS = 4;
const MAX_ROWS = 6;
/**
 * The composer's model picker: the input box turns into the knob's dark screen and grows upward to hold
 * providers and speed keys, search, models, an effort switch, then Permissions and context.
 */
export function ComposerModelPanelPopup(props: {
  /** The picker's popup ref, so its shortcuts can find Permissions and effort in here. */
  popupRef: RefObject<HTMLDivElement | null>;
  /** The badge; the panel takes over the composer around it. */
  triggerRef: RefObject<HTMLElement | null>;
  /** Permissions. */
  footer?: ReactNode;
  layerProps: Partial<ComponentProps<typeof PopoverPrimitive.Popup>>;
  providers: ReadonlyArray<ProviderInstanceEntry>;
  modelsFor: (entry: ProviderInstanceEntry) => ReadonlyArray<PickerModel>;
  activeInstanceId: ProviderInstanceId;
  activeModel: string;
  onPick: (instanceId: ProviderInstanceId, model: string, close: boolean) => void;
  onOpenProviderSetup?: ((instanceId: ProviderInstanceId) => void) | undefined;
  contextWindow: ContextWindowSnapshot | null;
  contextWarningPercent: number;
  traits: TraitsSelectionInput | null;
}) {
  const { popupRef, triggerRef } = props;
  return (
    <PopoverPrimitive.Portal>
      <OpenPopupRegistration />
      {/* Sits exactly on the composer, bottom edges together, and grows up from it. */}
      <PopoverPrimitive.Positioner
        anchor={() =>
          triggerRef.current?.closest("[data-chat-composer-surface]") ?? triggerRef.current
        }
        side="top"
        align="start"
        sideOffset={({ anchor }) => -anchor.height}
        collisionAvoidance={{ side: "shift", align: "shift" }}
        className="z-[130]"
      >
        <PopoverPrimitive.Popup
          {...props.layerProps}
          ref={popupRef}
          data-raincode-panel=""
          // Touch keeps the on-screen keyboard down until the search is tapped.
          initialFocus={() =>
            popupRef.current?.querySelector<HTMLElement>(
              window.matchMedia("(pointer: coarse)").matches
                ? "[data-panel-body]"
                : "[data-panel-search]",
            ) ?? null
          }
          // Always the dark screen, so dark-variant icons and controls inside stay legible.
          className="dark relative overflow-clip outline-none"
        >
          <PanelBody {...props} />
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

function PanelBody(props: Parameters<typeof ComposerModelPanelPopup>[0]) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const { providers } = props;
  const count = providers.length;
  const activeIndex = Math.max(
    0,
    providers.findIndex((entry) => entry.instanceId === props.activeInstanceId),
  );
  const catalog = providers.map((entry) => ({
    entry,
    models: isProviderInstancePickerReady(entry) ? props.modelsFor(entry) : [],
  }));
  const isCurrent = (entry: ProviderInstanceEntry, model: PickerModel) =>
    entry.instanceId === props.activeInstanceId && model.slug === props.activeModel;
  const view = useOwnerWindow();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publishes this picker's mount to global keydown handlers
  useLayoutEffect(() => registerModelPickerContent(view.document), [view]);
  const [frontState, setFront] = useState(activeIndex);
  // The catalog refreshes on open, so the stored positions are clamped to what is there now.
  const front = Math.min(frontState, Math.max(0, count - 1));
  const frontEntry = providers[front] ?? null;
  const ready = frontEntry ? isProviderInstancePickerReady(frontEntry) : false;
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  const rows: PanelRow[] = searching
    ? searchPanelRows(query, catalog, isCurrent)
    : frontEntry
      ? (catalog[front]?.models ?? []).map((model) => ({
          entry: frontEntry,
          model,
          current: isCurrent(frontEntry, model),
        }))
      : [];
  const currentRow = rows.findIndex((row) => row.current);
  const [highlightState, setHighlight] = useState(Math.max(0, currentRow));
  const highlight = Math.min(Math.max(0, highlightState), Math.max(0, rows.length - 1));
  const listRef = useRef<HTMLDivElement | null>(null);

  const [visibleRows] = useState(() =>
    Math.min(MAX_ROWS, Math.max(MIN_ROWS, catalog[activeIndex]?.models.length ?? 0)),
  );
  const listH = visibleRows * ROW + LIST_PAD;

  const go = (index: number) => {
    if (count === 0) return;
    const next = ((index % count) + count) % count;
    setFront(next);
    const entry = providers[next];
    setHighlight(
      Math.max(
        0,
        (catalog[next]?.models ?? []).findIndex((model) => entry && isCurrent(entry, model)),
      ),
    );
  };
  const pick = (index: number, close: boolean) => {
    const row = rows[index];
    if (!row || row.model.disabledReason) return;
    props.onPick(row.entry.instanceId, row.model.slug, close);
  };
  const moveTo = (index: number) => {
    setHighlight(index);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-panel-row="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const target = event.target as HTMLElement;
    const inSearch = target.hasAttribute("data-panel-search");
    // Keys typed on a focused control inside (effort dots, the speed keys) belong to that control.
    if (event.target !== event.currentTarget && !inSearch && !target.closest("[data-panel-row]"))
      return;
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !searching) {
      event.preventDefault();
      go(front + (event.key === "ArrowRight" ? 1 : -1));
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (rows.length > 0)
        moveTo(
          Math.min(rows.length - 1, Math.max(0, highlight + (event.key === "ArrowDown" ? 1 : -1))),
        );
    } else if (event.key === "Enter" && rows.length > 0) {
      event.preventDefault();
      const row = target.closest<HTMLElement>("[data-panel-row]");
      pick(row ? Number(row.dataset.panelRow) : highlight, true);
    } else if (event.key === "Escape" && searching) {
      // The first Escape clears the search; the next one closes the panel.
      event.preventDefault();
      event.stopPropagation();
      setQuery("");
      setHighlight(0);
    } else if (!inSearch && event.key.length === 1 && event.key !== " ") {
      // Typing anywhere in the panel starts a search.
      listRef.current
        ?.closest("[data-panel-body]")
        ?.querySelector<HTMLInputElement>("[data-panel-search]")
        ?.focus();
    }
  };

  const usage = props.contextWindow;
  const used = usage?.usedPercentage ?? null;
  const heat = used === null ? 0 : contextHeat(used, props.contextWarningPercent);

  return (
    <div
      tabIndex={-1}
      className="flex flex-col outline-none"
      data-panel-body=""
      onKeyDown={onKeyDown}
    >
      {/* Providers on the left; the speed and Ultracode keys on the right. */}
      <div
        className="flex shrink-0 items-center gap-1 px-3"
        style={{ height: TABS_H }}
        data-panel-rise=""
      >
        <div
          role="tablist"
          aria-label={gt`Providers`}
          className="flex min-w-0 items-center gap-1 overflow-x-auto"
        >
          {count < 2
            ? null
            : providers.map((entry, index) => (
                <SharedTooltipTrigger
                  key={entry.instanceId}
                  label={
                    entry.instanceId === props.activeInstanceId
                      ? `${entry.displayName} · ${gt`In use`}`
                      : entry.displayName
                  }
                  render={
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!searching && index === front}
                      aria-label={entry.displayName}
                      tabIndex={-1}
                      onClick={() => {
                        setQuery("");
                        go(index);
                      }}
                      className="relative grid size-8 shrink-0 place-items-center rounded-lg outline-none"
                      data-panel-provider={!searching && index === front ? "front" : ""}
                    />
                  }
                >
                  <ProviderInstanceIcon
                    driverKind={entry.driverKind}
                    displayName={entry.displayName}
                    accentColor={entry.accentColor}
                    acpRegistryAgentId={entry.acpRegistryAgentId}
                    acpRegistryIconUrl={entry.acpRegistryIconUrl}
                    className="size-4"
                    iconClassName="size-4"
                  />
                  {entry.instanceId === props.activeInstanceId ? (
                    <span aria-hidden data-panel-in-use="" />
                  ) : null}
                </SharedTooltipTrigger>
              ))}
        </div>
        {props.traits ? <PanelKeys traits={props.traits} /> : null}
      </div>

      <label
        className="mx-2.5 flex shrink-0 items-center gap-2 rounded-lg px-2"
        style={{ height: SEARCH_H - 4, marginBottom: 4 }}
        data-panel-search-row=""
      >
        <SearchIcon aria-hidden className="size-3.5 shrink-0 opacity-50" />
        <input
          type="text"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlight(0);
          }}
          placeholder={gt`Search models`}
          aria-label={gt`Search models`}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          data-panel-search=""
        />
        {!searching && frontEntry ? (
          <span className="shrink-0" data-fan-caps="">
            {frontEntry.displayName}
          </span>
        ) : null}
      </label>

      <div
        ref={listRef}
        role="listbox"
        aria-label={gt`Models`}
        className="shrink-0 overflow-y-auto overscroll-contain px-2.5"
        style={{ height: listH }}
        data-panel-rise=""
      >
        {!searching && frontEntry && !ready ? (
          <div className="flex h-full flex-col items-center justify-center gap-2">
            <span data-fan-caps="">{gt`Not set up yet`}</span>
            {props.onOpenProviderSetup ? (
              <button
                type="button"
                className="rounded-full px-3 py-1 text-xs"
                data-fan-key=""
                onClick={() => props.onOpenProviderSetup?.(frontEntry.instanceId)}
              >
                {gt`Set up ${{ provider: frontEntry.displayName }}`}
              </button>
            ) : null}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex h-full items-center justify-center" data-fan-caps="">
            {searching ? gt`No models found` : gt`No models`}
          </div>
        ) : (
          <div
            key={searching ? "search" : (frontEntry?.instanceId ?? "")}
            className="flex flex-col"
          >
            {rows.map((row, index) => (
              <SharedTooltipTrigger
                key={`${row.entry.instanceId}:${row.model.slug}`}
                disabled={row.model.disabledReason === null}
                label={row.model.disabledReason ?? ""}
                render={
                  <button
                    type="button"
                    role="option"
                    aria-selected={row.current}
                    aria-disabled={row.model.disabledReason !== null || undefined}
                    tabIndex={-1}
                    data-panel-row={index}
                    data-panel-model={row.current ? "current" : ""}
                    data-highlighted={index === highlight || undefined}
                    onPointerMove={() => {
                      if (index !== highlight) setHighlight(index);
                    }}
                    onClick={() => pick(index, false)}
                    onDoubleClick={() => pick(index, true)}
                    className="flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 text-left text-sm outline-none"
                  />
                }
              >
                <span className="grid size-3.5 shrink-0 place-items-center">
                  {searching ? (
                    <ProviderInstanceIcon
                      driverKind={row.entry.driverKind}
                      displayName={row.entry.displayName}
                      accentColor={row.entry.accentColor}
                      acpRegistryAgentId={row.entry.acpRegistryAgentId}
                      acpRegistryIconUrl={row.entry.acpRegistryIconUrl}
                      className="size-3.5"
                      iconClassName="size-3.5"
                    />
                  ) : row.current ? (
                    <span aria-hidden data-fan-dot="" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{row.model.label}</span>
                {searching && row.current ? <span aria-hidden data-fan-dot="" /> : null}
                {searching ? (
                  <span className="shrink-0" data-fan-caps="">
                    {row.entry.displayName}
                  </span>
                ) : null}
                {row.model.isNew ? <span data-fan-caps="signal">{gt`New`}</span> : null}
                {row.model.isUnavailable ? <span data-fan-caps="">{gt`Unavailable`}</span> : null}
              </SharedTooltipTrigger>
            ))}
          </div>
        )}
      </div>

      {props.traits ? <PanelEffort traits={props.traits} /> : null}

      <div
        className="flex shrink-0 items-center gap-2 px-2.5"
        style={{ height: FOOTER_H }}
        data-panel-footer=""
        data-panel-rise=""
      >
        <div className="shrink-0">{props.footer}</div>
        {usage ? (
          <div className="ms-auto flex min-w-0 items-center gap-2 pe-1.5">
            <span className="truncate" data-fan-caps="">
              {`${used === null ? "" : `${Math.round(Math.min(100, used))}% · `}${formatContextWindowTokens(usage.usedTokens, locale)}${usage.maxTokens ? ` / ${formatContextWindowTokens(usage.maxTokens, locale)}` : ""}`}
            </span>
            {/* Context, as a short bar that fills left to right. */}
            <span aria-hidden className="w-11 shrink-0" data-panel-context-track="">
              {used !== null && used > 0 ? (
                <span
                  data-panel-context-fill=""
                  style={{
                    width: `${Math.min(100, used)}%`,
                    background: `color-mix(in oklch, var(--color-monsoon) ${Math.round(heat * 100)}%, var(--muted-foreground))`,
                  }}
                />
              ) : null}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Effort as a slider: a native range on top handles drag, keys and screen readers; underneath, the fill and
 * thumb spring between one detent per level, and the level's name reads out above.
 */
function PanelEffort(props: { traits: TraitsSelectionInput }) {
  const gt = useGT();
  const controls = usePickerControls(props.traits);
  const effort = controls?.effort;
  if (!effort) return null;
  const { levels } = effort;
  const last = Math.max(1, levels.length - 1);
  const at = Math.min(levels.length - 1, Math.max(0, effort.at));
  const set = (index: number) => {
    const level = levels[index];
    if (level && index !== at && !effort.locked) controls.changeEffort(level.id);
  };
  return (
    <div
      className="flex shrink-0 flex-col gap-1.5 px-4 pt-3 pb-3"
      data-panel-effort-section=""
      data-model-picker-effort=""
      data-panel-rise=""
    >
      <div className="flex items-baseline justify-between px-0.5">
        <span data-fan-caps="">{gt`Effort`}</span>
        <span key={at} className="inline-block" data-panel-effort-now="">
          {levels[at]?.label}
        </span>
      </div>
      <div
        className="relative h-7"
        data-panel-slider=""
        data-locked={effort.locked || undefined}
        style={{ "--effort-at": at / last } as CSSProperties}
      >
        <span aria-hidden data-panel-slider-track="">
          <span data-panel-slider-fill="" />
          {/* Where the thumb's centre can go: inset by its radius, like the native thumb underneath. */}
          <span data-panel-slider-rail="">
            {levels.map((level, index) => (
              <span
                key={level.id}
                data-panel-slider-tick={index <= at ? "lit" : ""}
                style={{ left: `${(index / last) * 100}%` }}
              />
            ))}
            <span data-panel-slider-thumb="">
              <span key={at} data-panel-slider-pulse="" />
            </span>
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={at}
          disabled={effort.locked}
          aria-label={effort.label}
          aria-valuetext={levels[at]?.label}
          data-effort-level=""
          onChange={(event) => set(Number(event.target.value))}
          className="absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </div>
      <div className="relative mx-3.5 h-4">
        {levels.map((level, index) => (
          <button
            key={level.id}
            type="button"
            tabIndex={-1}
            disabled={effort.locked}
            onClick={() => set(index)}
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-xs outline-none"
            style={{ left: `${(index / last) * 100}%` }}
            data-panel-slider-label={index === at ? "on" : index < at ? "under" : ""}
          >
            {level.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function PanelKeys(props: { traits: TraitsSelectionInput }) {
  const controls = usePickerControls(props.traits);
  if (!controls) return null;
  const { speedKey, ultraKey } = controls;
  return (
    <div className="ms-auto flex shrink-0 gap-1.5">
      {speedKey ? (
        <PanelKey on={speedKey.on} label={speedKey.label} onToggle={speedKey.toggle}>
          <ZapIcon className="size-3.5" />
        </PanelKey>
      ) : null}
      {ultraKey ? (
        <PanelKey on={ultraKey.on} label={ultraKey.label} onToggle={ultraKey.toggle}>
          <WorkflowIcon className="size-3.5" />
        </PanelKey>
      ) : null}
    </div>
  );
}

function PanelKey(props: {
  on: boolean;
  label: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      label={props.label}
      render={
        <button
          type="button"
          aria-pressed={props.on}
          aria-label={props.label}
          onClick={props.onToggle}
          className="grid size-7 place-items-center rounded-full outline-none"
          data-fan-key={props.on ? "on" : ""}
        />
      }
    >
      {props.children}
    </SharedTooltipTrigger>
  );
}
