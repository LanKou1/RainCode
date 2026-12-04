import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import {
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ProviderInstanceId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { WorkflowIcon, ZapIcon } from "lucide-react";
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type WheelEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { formatContextWindowTokens } from "~/lib/contextWindow";
import { registerModelPickerContent } from "../../modelPickerVisibility";
import { isProviderInstancePickerReady, type ProviderInstanceEntry } from "../../providerInstances";
import { contextHeat } from "./ComposerModelBadge.logic";
import {
  APEX_BELOW,
  DIAL_CENTER_X,
  DIAL_CENTER_Y,
  DIAL_MARGIN,
  DIAL_SIZE,
  DIAL_VISIBLE_DEGREES,
  dialAngles,
  dialArc,
  FAN_HEIGHT,
  FAN_LIFT,
  FAN_WIDTH,
  NAME_RADIUS,
  RING_RADIUS,
} from "./ComposerModelFan.logic";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { getDisplayModelName, type ModelEsque } from "./providerIconUtils";
import { type TraitsSelectionInput, useTraitsSelection } from "./TraitsPicker";

const APEX_Y = FAN_HEIGHT + APEX_BELOW;
const NAME_FONT_PX = 12;
const SIDE_PROVIDER_X = DIAL_SIZE / 2 + 28;
const KEY_RADIUS = DIAL_SIZE / 2 + 20;
// ponytail: names are spaced by an estimated width; measure them if long names start to touch.
const nameWidth = (model: FanModel) =>
  model.label.length * NAME_FONT_PX * 0.54 + (model.isNew ? 28 : 0);

export interface FanModel {
  readonly slug: string;
  readonly label: string;
  readonly isNew: boolean;
  readonly isUnavailable: boolean;
  readonly disabledReason: string | null;
}

/**
 * The composer's model picker: the badge, enlarged into a disc. Models ride the inside of the
 * ring and turn to the top (scroll, ↑↓, click); other providers wait outside either side (← →).
 */
export function ComposerModelFanPopup(props: {
  triggerRef: RefObject<HTMLElement | null>;
  layerProps: Partial<ComponentProps<typeof PopoverPrimitive.Popup>>;
  providers: ReadonlyArray<ProviderInstanceEntry>;
  modelsFor: (entry: ProviderInstanceEntry) => ReadonlyArray<FanModel>;
  activeInstanceId: ProviderInstanceId;
  activeModel: string;
  onPick: (instanceId: ProviderInstanceId, model: string, close: boolean) => void;
  onOpenProviderSetup?: ((instanceId: ProviderInstanceId) => void) | undefined;
  contextWindow: ContextWindowSnapshot | null;
  contextWarningPercent: number;
  traits: TraitsSelectionInput | null;
  lockScroll: (popup: HTMLElement | null) => (() => void) | undefined;
}) {
  const [apexX, setApexX] = useState(FAN_WIDTH / 2);
  const popupRef = useRef<HTMLDivElement | null>(null);
  // Collision shifting can slide the popup sideways; the dial must stay over the badge.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures where the positioned popup landed relative to the badge
  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      const popup = popupRef.current;
      const trigger = props.triggerRef.current;
      if (!popup || !trigger) return;
      // The positioner, not the popup: the popup is mid scale-in, so its rect is shrunk.
      const p = (popup.parentElement ?? popup).getBoundingClientRect();
      const t = trigger.getBoundingClientRect();
      if (p.width === 0) return;
      setApexX(Math.round(t.left + t.width / 2 - p.left));
    };
    const again = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    again();
    window.addEventListener("resize", again);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", again);
    };
  }, [props.triggerRef]);

  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        side="top"
        align="center"
        sideOffset={FAN_LIFT}
        collisionAvoidance={{ side: "none", align: "shift" }}
        className="z-[130]"
      >
        <PopoverPrimitive.Popup
          {...props.layerProps}
          ref={(popup) => {
            popupRef.current = popup;
            const unlock = props.lockScroll(popup);
            return () => {
              popupRef.current = null;
              unlock?.();
            };
          }}
          data-raincode-fan=""
          initialFocus={() =>
            popupRef.current?.querySelector<HTMLElement>("[data-fan-dial]") ?? null
          }
          className="relative outline-none"
          style={{
            width: FAN_WIDTH,
            height: FAN_HEIGHT,
            transformOrigin: `${apexX}px ${APEX_Y}px`,
          }}
        >
          <FanBody {...props} apexX={apexX} />
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

function FanBody(
  props: Parameters<typeof ComposerModelFanPopup>[0] & {
    apexX: number;
  },
) {
  const gt = useGT();
  const id = useId();
  const { providers } = props;
  const count = providers.length;
  const activeIndex = Math.max(
    0,
    providers.findIndex((entry) => entry.instanceId === props.activeInstanceId),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publishes this picker's mount to global keydown handlers
  useLayoutEffect(() => registerModelPickerContent(), []);
  const [frontState, setFront] = useState(activeIndex);
  // The catalog refreshes on open, so the stored positions are clamped to what is there now.
  const front = Math.min(frontState, Math.max(0, count - 1));
  const wheel = useRef({ sum: 0, until: 0 });
  const frontEntry = providers[front] ?? null;
  const models = frontEntry ? props.modelsFor(frontEntry) : [];
  const ready = frontEntry ? isProviderInstancePickerReady(frontEntry) : false;
  const isActiveProvider = frontEntry?.instanceId === props.activeInstanceId;
  const currentRow = isActiveProvider
    ? models.findIndex((model) => model.slug === props.activeModel)
    : -1;
  const [highlightState, setHighlight] = useState(Math.max(0, currentRow));
  const highlight = Math.min(Math.max(0, highlightState), Math.max(0, models.length - 1));
  const showNames = ready && models.length > 0;
  const widths = models.map(nameWidth);
  const angles = dialAngles(widths, highlight, NAME_RADIUS);

  const go = (index: number) => {
    if (count === 0) return;
    const next = ((index % count) + count) % count;
    setFront(next);
    const entry = providers[next];
    const rows = entry ? props.modelsFor(entry) : [];
    const current =
      entry?.instanceId === props.activeInstanceId
        ? rows.findIndex((model) => model.slug === props.activeModel)
        : -1;
    setHighlight(Math.max(0, current));
  };
  const turn = (step: number) => {
    if (models.length > 0) setHighlight(Math.min(models.length - 1, Math.max(0, highlight + step)));
  };

  const pick = (index: number, close: boolean) => {
    const model = models[index];
    if (!frontEntry || !model || model.disabledReason) return;
    props.onPick(frontEntry.instanceId, model.slug, close);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    // Keys typed on a focused control inside (effort dots, the speed keys) belong to that control.
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      go(front + (event.key === "ArrowRight" ? 1 : -1));
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      turn(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && showNames) {
      event.preventDefault();
      pick(highlight, true);
    }
  };

  // Scrolling turns the ring a notch per push; a sideways trackpad swipe changes provider.
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = sideways ? event.deltaX : event.deltaY;
    const now = event.timeStamp;
    if (now < wheel.current.until) return;
    wheel.current.sum += delta;
    if (Math.abs(wheel.current.sum) < 40) return;
    const step = Math.sign(wheel.current.sum);
    if (sideways) go(front + step);
    else turn(step);
    wheel.current = { sum: 0, until: now + (sideways ? 260 : 70) };
  };

  // The ring parts over the name at the top, like the badge's, and fills from the gap's left end.
  const gapHalf = showNames
    ? ((widths[highlight] ?? 0) / 2 / NAME_RADIUS) * (180 / Math.PI) + 7
    : 0;
  const ringFrom = gapHalf;
  const ringTo = 360 - gapHalf - (showNames ? 0 : 0.01);
  const usage = props.contextWindow;
  const used = usage?.usedPercentage ?? null;
  const heat = used === null ? 0 : contextHeat(used, props.contextWarningPercent);
  const fillFrom = ringTo - (ringTo - ringFrom) * Math.min(1, (used ?? 0) / 100);

  const sides = count < 2 ? [] : count === 2 ? [1] : [-1, 1];

  return (
    <div
      tabIndex={-1}
      className="absolute top-0 outline-none"
      data-fan-dial=""
      style={{ left: props.apexX - DIAL_CENTER_X, width: FAN_WIDTH, height: FAN_HEIGHT }}
      onKeyDown={onKeyDown}
      onWheel={onWheel}
      data-model-picker-content=""
    >
      {sides.map((offset) => {
        const index = (((front + offset) % count) + count) % count;
        const entry = providers[index];
        if (!entry) return null;
        return (
          <button
            key={`${offset}:${entry.instanceId}`}
            type="button"
            aria-label={entry.displayName}
            tabIndex={-1}
            onClick={() => go(index)}
            className="absolute grid size-9 place-items-center rounded-full outline-none"
            data-fan-provider="side"
            style={{
              left: DIAL_CENTER_X + offset * SIDE_PROVIDER_X,
              top: DIAL_CENTER_Y,
              transform: "translate(-50%, -50%)",
            }}
          >
            <ProviderInstanceIcon
              driverKind={entry.driverKind}
              displayName={entry.displayName}
              accentColor={entry.accentColor}
              acpRegistryAgentId={entry.acpRegistryAgentId}
              acpRegistryIconUrl={entry.acpRegistryIconUrl}
              className="size-4.5"
              iconClassName="size-4.5"
            />
          </button>
        );
      })}

      <div
        aria-hidden
        className="absolute rounded-full"
        data-fan-disc=""
        style={{ left: DIAL_MARGIN, top: 0, width: DIAL_SIZE, height: DIAL_SIZE }}
      />

      <svg
        width={FAN_WIDTH}
        height={FAN_HEIGHT}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        <path id={`${id}-top`} d={dialArc(NAME_RADIUS, -90, 90)} fill="none" />
        <path d={dialArc(RING_RADIUS, ringFrom, ringTo)} fill="none" data-fan-ring="" />
        {used !== null && used > 0 ? (
          <path
            d={dialArc(RING_RADIUS, fillFrom, ringTo)}
            fill="none"
            data-fan-ring="used"
            style={{
              stroke: `color-mix(in oklch, var(--color-monsoon) ${Math.round(heat * 100)}%, var(--muted-foreground))`,
            }}
          />
        ) : null}
        {showNames && frontEntry ? (
          <g
            key={frontEntry.instanceId}
            role="listbox"
            aria-label={gt("Models")}
            data-raincode-fan-swap=""
          >
            {models.map((model, index) => {
              const angle = angles[index] ?? 0;
              const hidden = Math.abs(angle) > DIAL_VISIBLE_DEGREES;
              const current = isActiveProvider && model.slug === props.activeModel;
              const fade = Math.min(1, Math.abs(angle) / DIAL_VISIBLE_DEGREES);
              return (
                <g
                  key={model.slug}
                  role="option"
                  aria-selected={current}
                  aria-disabled={model.disabledReason !== null || undefined}
                  aria-label={model.label}
                  data-fan-name={index === highlight ? "top" : ""}
                  onClick={() => {
                    setHighlight(index);
                    pick(index, false);
                  }}
                  onDoubleClick={() => pick(index, true)}
                  pointerEvents={hidden ? "none" : "bounding-box"}
                  style={{
                    transform: `rotate(${angle}deg)`,
                    transformOrigin: `${DIAL_CENTER_X}px ${DIAL_CENTER_Y}px`,
                    opacity: hidden ? 0 : 1 - 0.75 * fade ** 1.4,
                  }}
                >
                  {model.disabledReason ? <title>{model.disabledReason}</title> : null}
                  <text textAnchor="middle" fontSize={NAME_FONT_PX}>
                    <textPath href={`#${id}-top`} startOffset="50%">
                      {model.label}
                      {model.isNew ? (
                        <tspan dx="5" data-fan-caps="signal">
                          {gt("New")}
                        </tspan>
                      ) : null}
                    </textPath>
                  </text>
                  {current ? (
                    <circle
                      cx={DIAL_CENTER_X}
                      cy={DIAL_CENTER_Y - NAME_RADIUS + 8}
                      r="2.5"
                      data-fan-dot=""
                    />
                  ) : null}
                </g>
              );
            })}
          </g>
        ) : null}
      </svg>

      {frontEntry ? (
        <button
          type="button"
          aria-label={models[highlight]?.label ?? frontEntry.displayName}
          onClick={() => {
            if (showNames) pick(highlight, true);
          }}
          className="absolute grid size-14 place-items-center rounded-full outline-none"
          data-fan-provider="front"
          style={{
            left: DIAL_CENTER_X,
            top: DIAL_CENTER_Y - 6,
            transform: "translate(-50%, -50%)",
          }}
        >
          <span key={frontEntry.instanceId} className="grid" data-raincode-fan-swap="">
            <ProviderInstanceIcon
              driverKind={frontEntry.driverKind}
              displayName={frontEntry.displayName}
              accentColor={frontEntry.accentColor}
              acpRegistryAgentId={frontEntry.acpRegistryAgentId}
              acpRegistryIconUrl={frontEntry.acpRegistryIconUrl}
              className="size-7"
              iconClassName="size-7"
            />
          </span>
        </button>
      ) : null}

      {frontEntry ? (
        <span
          key={frontEntry.instanceId}
          className="pointer-events-none absolute whitespace-nowrap"
          data-fan-title=""
          data-raincode-fan-swap=""
          style={{ left: DIAL_CENTER_X, top: DIAL_CENTER_Y + 30, transform: "translateX(-50%)" }}
        >
          {frontEntry.displayName}
        </span>
      ) : null}

      {frontEntry && !showNames ? (
        <div
          className="absolute flex flex-col items-center gap-1.5"
          style={{ left: DIAL_CENTER_X, top: 30, transform: "translateX(-50%)" }}
        >
          <span data-fan-caps="">{ready ? gt("No models") : gt("Not set up yet")}</span>
          {!ready && props.onOpenProviderSetup ? (
            <button
              type="button"
              className="rounded-full px-3 py-1 text-xs"
              data-fan-key=""
              onClick={() => props.onOpenProviderSetup?.(frontEntry.instanceId)}
            >
              {gt("Set up {provider}", { provider: frontEntry.displayName })}
            </button>
          ) : null}
        </div>
      ) : null}

      {props.traits ? <FanTraits traits={props.traits} /> : null}

      {usage ? (
        <span
          className="pointer-events-none absolute whitespace-nowrap"
          data-fan-caps=""
          style={{ left: DIAL_CENTER_X, top: DIAL_CENTER_Y + 78, transform: "translateX(-50%)" }}
        >
          {`${used === null ? "" : `${Math.round(used)}% · `}${formatContextWindowTokens(usage.usedTokens)}${usage.maxTokens ? ` / ${formatContextWindowTokens(usage.maxTokens)}` : ""}`}
        </span>
      ) : null}
    </div>
  );
}

/** The effort, speed and Ultracode controls for the current model, shared by the dial and the panel. */
export function useFanControls(input: TraitsSelectionInput) {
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

/** Effort dots under the provider's name; Fast and Ultracode as keys outside the disc's lower edge. */
function FanTraits(props: { traits: TraitsSelectionInput }) {
  const controls = useFanControls(props.traits);
  if (!controls) return null;
  const { effort, speedKey, ultraKey } = controls;
  return (
    <>
      {speedKey ? (
        <FanKey degrees={225} on={speedKey.on} label={speedKey.label} onToggle={speedKey.toggle}>
          <ZapIcon className="size-3.5" />
        </FanKey>
      ) : null}
      {ultraKey ? (
        <FanKey degrees={135} on={ultraKey.on} label={ultraKey.label} onToggle={ultraKey.toggle}>
          <WorkflowIcon className="size-3.5" />
        </FanKey>
      ) : null}
      {effort ? (
        <div
          className="absolute flex items-center gap-1.5"
          style={{ left: DIAL_CENTER_X, top: DIAL_CENTER_Y + 52, transform: "translateX(-50%)" }}
        >
          <FanEffortDots effort={effort} onChange={controls.changeEffort} />
        </div>
      ) : null}
    </>
  );
}

/** Effort as a row of dots, lit up to the current level, with the level's name. */
function FanEffortDots(props: {
  effort: NonNullable<NonNullable<ReturnType<typeof useFanControls>>["effort"]>;
  onChange: (id: string) => void;
}) {
  const { label, levels, at, locked } = props.effort;
  return (
    <>
      <div role="radiogroup" aria-label={label} className="flex">
        {levels.map((level, index) => (
          <button
            key={level.id}
            type="button"
            role="radio"
            aria-checked={index === at}
            aria-label={level.label}
            disabled={locked}
            data-effort-level=""
            onClick={() => props.onChange(level.id)}
            className="grid h-5 w-3.5 place-items-center outline-none disabled:opacity-40"
          >
            <span data-fan-effort-dot={at >= 0 && index <= at ? "on" : ""} />
          </button>
        ))}
      </div>
      <span className="whitespace-nowrap" data-fan-caps="">
        {at >= 0 ? levels[at]?.label : label}
      </span>
    </>
  );
}

/** A lipped key sitting just outside the disc, `degrees` clockwise from 12 o'clock. */
function FanKey(props: {
  degrees: number;
  on: boolean;
  label: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  const radians = (props.degrees * Math.PI) / 180;
  return (
    <button
      type="button"
      aria-pressed={props.on}
      aria-label={props.label}
      onClick={props.onToggle}
      className="absolute grid size-7 place-items-center rounded-full outline-none"
      data-fan-key={props.on ? "on" : ""}
      style={{
        left: DIAL_CENTER_X + KEY_RADIUS * Math.sin(radians),
        top: DIAL_CENTER_Y - KEY_RADIUS * Math.cos(radians),
        transform: "translate(-50%, -50%)",
      }}
    >
      {props.children}
    </button>
  );
}

export function fanModelsFor(input: {
  entry: ProviderInstanceEntry;
  options: ReadonlyArray<ModelEsque>;
  activeInstanceId: ProviderInstanceId;
  activeModel: string;
  hiddenSlug?: string | undefined;
  disabledReason: (model: string) => string | null;
}): ReadonlyArray<FanModel> {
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
