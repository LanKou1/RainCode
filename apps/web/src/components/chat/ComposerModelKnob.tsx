import { useGT } from "gt-react";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";

import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatContextWindowTokens } from "~/lib/contextWindow";
import { contextHeat } from "./ComposerModelBadge.logic";

import { type PickerModel, usePickerControls } from "./composerModelPicker";
import { knobDetentAngles, nearestDetent } from "./ComposerModelKnob.logic";
import type { TraitsSelectionInput } from "./TraitsPicker";

/** Holding this long (without moving) turns a press into the knob; a quicker click opens the picker. */
const HOLD_MS = 220;
// Sized so the dial fits the composer's height with even room above the scales and below the key.
const EFFORT_R = 35;
const MODEL_R = 56;
/** Pointing closer in than this picks effort, further out picks a model. */
const RING_SPLIT = (EFFORT_R + MODEL_R) / 2;
const DEAD_ZONE = 12;
const DIAL_BOX = 176;
/**
 * The badge sits in the composer's bottom-left corner, so the knob moves this far up and in as it grows: clear of
 * the corner and the edges, and the context bar, which leaves the ring's bottom, never has to move up later.
 */
const KNOB_SHIFT_X = 15;
const KNOB_LIFT = 14;
/** The badge's context ring rides the knob's rim at this radius, and unrolls from its bottom. */
const TAPE_R = 20;
/** Once unrolled, the bar lets go of the knob and sits this far from its centre. */
const TAPE_GAP = 32;
const TAPE_RING = `M 0 ${TAPE_R} A ${TAPE_R} ${TAPE_R} 0 1 0 0 ${-TAPE_R} A ${TAPE_R} ${TAPE_R} 0 1 0 0 ${TAPE_R}`;

interface KnobLevel {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
}

interface KnobEffort {
  readonly levels: ReadonlyArray<KnobLevel>;
  readonly at: number;
  readonly locked: boolean;
  readonly change: (id: string) => void;
}

interface KnobProps {
  traits: TraitsSelectionInput | null;
  /** The current provider's models, in picker order. */
  models: ReadonlyArray<PickerModel>;
  activeModel: string;
  providerName: string;
  /** The provider's logo, for the knob's face. */
  logo: ReactNode;
  onPickModel: (slug: string) => void;
  onHoldChange?: ((held: boolean) => void) | undefined;
  /** The badge's context ring, which rolls out across the screen as a bar while the knob is held. */
  contextWindow: ContextWindowSnapshot | null;
  contextWarningPercent: number;
  children: ReactNode;
}

type Aim = { ring: "effort" | "model"; index: number };

/**
 * The composer badge as a knob, like the Tenon effort knob: press and hold and it grows into a key
 * with two scales round it, models outside and effort inside. Point where you want it and the
 * composer's input becomes its screen; let go to set it. ← → turn models and ↑ ↓ effort from the
 * keyboard. A quick click still opens the picker.
 */
export function ComposerModelKnob(props: KnobProps) {
  return props.traits ? (
    <KnobWithEffort {...props} traits={props.traits} />
  ) : (
    <Knob {...props} effort={null} />
  );
}

function KnobWithEffort(props: KnobProps & { traits: TraitsSelectionInput }) {
  const controls = usePickerControls(props.traits);
  const effort = controls?.effort;
  return <Knob {...props} effort={effort ? { ...effort, change: controls.changeEffort } : null} />;
}

function Knob(props: KnobProps & { effort: KnobEffort | null }) {
  const gt = useGT();
  const knobRef = useRef<HTMLSpanElement>(null);
  const press = useRef<{ x: number; y: number; id: number; timer: number } | null>(null);
  const swallowClick = useRef(false);
  const lingerTimer = useRef(0);
  const [held, setHeld] = useState(false);
  // After you let go the dial shrinks back into the badge and the screen un-lights; these hold
  // them on screen until their exit animations end.
  const [dialClosing, setDialClosing] = useState(false);
  const [rolledBack, setRolledBack] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [screenClosing, setScreenClosing] = useState(false);
  const [aim, setAim] = useState<Aim | null>(null);
  const [flips, setFlips] = useState(0);
  const [place, setPlace] = useState<{ cx: number; cy: number; screen: DOMRect | null } | null>(
    null,
  );

  const models = props.models.filter((model) => model.disabledReason === null);
  const modelAt = models.findIndex((model) => model.slug === props.activeModel);
  const effort = props.effort && !props.effort.locked ? props.effort : null;
  const effortAngles = knobDetentAngles(effort?.levels.length ?? 0);
  const modelAngles = knobDetentAngles(models.length);
  const restingAim: Aim | null = effort
    ? { ring: "effort", index: Math.max(0, effort.at) }
    : models.length > 0
      ? { ring: "model", index: Math.max(0, modelAt) }
      : null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the screen's linger timer when the badge unmounts
  useEffect(() => () => window.clearTimeout(lingerTimer.current), []);

  const aimTo = (next: Aim) => {
    if (aim?.ring === next.ring && aim.index === next.index) return;
    setAim(next);
    setFlips((count) => count + 1);
  };
  const commit = (target: Aim | null) => {
    if (!target) return;
    if (target.ring === "effort" && effort && target.index !== effort.at) {
      const level = effort.levels[target.index];
      if (level) effort.change(level.id);
    }
    if (target.ring === "model") {
      const model = models[target.index];
      if (model && model.slug !== props.activeModel) props.onPickModel(model.slug);
    }
  };
  const linger = (ms: number) => {
    window.clearTimeout(lingerTimer.current);
    lingerTimer.current = window.setTimeout(() => setScreenClosing(true), ms);
  };
  const measure = () => {
    const badge = knobRef.current?.getBoundingClientRect();
    if (!badge) return;
    // The whole composer becomes the instrument: the screen covers it and the knob sits on it.
    const surface = knobRef.current?.closest("[data-chat-composer-surface]");
    setPlace({
      cx: badge.left + badge.width / 2 + KNOB_SHIFT_X,
      cy: badge.top + badge.height / 2 - KNOB_LIFT,
      screen: surface?.getBoundingClientRect() ?? null,
    });
  };
  const open = (pointerId: number) => {
    if (!restingAim) return;
    measure();
    try {
      knobRef.current?.setPointerCapture(pointerId);
    } catch {
      // The press may already have ended; the knob still opens for the keyboard.
    }
    window.clearTimeout(lingerTimer.current);
    setAim(restingAim);
    setHeld(true);
    setDialClosing(false);
    setRolledBack(false);
    setScreenOn(true);
    setScreenClosing(false);
    props.onHoldChange?.(true);
  };

  // Held, the knob points where the cursor is: the angle from its centre picks the detent, the
  // distance picks the scale.
  const aimAt = (clientX: number, clientY: number) => {
    if (!place) return;
    const dx = clientX - place.cx;
    const dy = clientY - place.cy;
    const distance = Math.hypot(dx, dy);
    if (distance < DEAD_ZONE) return;
    const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const wantsModel = distance > RING_SPLIT || effortAngles.length === 0;
    const ring = wantsModel && modelAngles.length > 0 ? "model" : "effort";
    const angles = ring === "model" ? modelAngles : effortAngles;
    if (angles.length === 0) return;
    aimTo({ ring, index: nearestDetent(angle, angles) });
  };

  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 || !restingAim) return;
    const pointerId = event.pointerId;
    press.current = {
      x: event.clientX,
      y: event.clientY,
      id: pointerId,
      timer: window.setTimeout(() => open(pointerId), HOLD_MS),
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    if (held) {
      aimAt(event.clientX, event.clientY);
      return;
    }
    const pending = press.current;
    if (pending && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 6) {
      window.clearTimeout(pending.timer);
      open(pending.id);
    }
  };
  const onPointerEnd = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    if (!held) return;
    swallowClick.current = true;
    setHeld(false);
    setDialClosing(true);
    setRolledBack(true);
    props.onHoldChange?.(false);
    commit(aim);
    // The screen starts leaving while the badge is still springing back, so the two land together.
    linger(250);
  };
  const onClickCapture = (event: MouseEvent<HTMLSpanElement>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  // ← → turn models and ↑ ↓ effort while the badge has focus; each press sets it and shows the screen.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const step =
      event.key === "ArrowUp" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowDown" || event.key === "ArrowLeft"
          ? -1
          : 0;
    if (step === 0) return;
    const ring = event.key === "ArrowUp" || event.key === "ArrowDown" ? "effort" : "model";
    const count = ring === "effort" ? (effort?.levels.length ?? 0) : models.length;
    if (count === 0) return;
    event.preventDefault();
    const from = ring === "effort" ? Math.max(0, effort?.at ?? 0) : Math.max(0, modelAt);
    const target = { ring, index: Math.min(count - 1, Math.max(0, from + step)) } as const;
    measure();
    aimTo(target);
    setScreenOn(true);
    setScreenClosing(false);
    commit(target);
    linger(1200);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens on the trigger button, which owns focus, for the knob's arrow keys
  useEffect(() => {
    const button = knobRef.current?.closest("button");
    if (!button) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    button.addEventListener("keydown", listener);
    return () => button.removeEventListener("keydown", listener);
  }, []);

  const shown = aim ?? restingAim;
  return (
    <span
      ref={knobRef}
      className="relative block touch-none"
      data-composer-model-knob=""
      data-held={held || undefined}
      data-tape={props.contextWindow ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={onClickCapture}
    >
      {props.children}
      {(held || dialClosing) && place
        ? createPortal(
            <div
              aria-hidden
              className="pointer-events-none fixed z-[140]"
              style={
                {
                  left: place.cx - DIAL_BOX / 2,
                  top: place.cy - DIAL_BOX / 2,
                  width: DIAL_BOX,
                  height: DIAL_BOX,
                  "--knob-from": `${-KNOB_SHIFT_X}px ${KNOB_LIFT}px`,
                } as CSSProperties
              }
              data-knob-dial=""
              data-closing={held ? undefined : ""}
              onAnimationEnd={(event) => {
                if (event.animationName === "raincode-knob-shrink") setDialClosing(false);
              }}
            >
              <svg
                viewBox={`${-DIAL_BOX / 2} ${-DIAL_BOX / 2} ${DIAL_BOX} ${DIAL_BOX}`}
                className="absolute inset-0 size-full overflow-visible"
              >
                <KnobScale
                  radius={MODEL_R}
                  angles={modelAngles}
                  current={modelAt}
                  aimed={shown?.ring === "model" ? shown.index : -1}
                />
                <KnobScale
                  radius={EFFORT_R}
                  angles={effortAngles}
                  current={effort?.at ?? -1}
                  aimed={shown?.ring === "effort" ? shown.index : -1}
                  filled
                />
              </svg>
              <span
                className="absolute inset-0 m-auto grid size-11 place-items-center rounded-full"
                data-knob-key=""
              >
                {props.logo}
                <span
                  className="absolute inset-0 rounded-full"
                  style={{
                    rotate: `${
                      shown
                        ? ((shown.ring === "model" ? modelAngles : effortAngles)[shown.index] ?? 0)
                        : 0
                    }deg`,
                  }}
                  data-knob-needle=""
                >
                  <span />
                </span>
              </span>
              {props.contextWindow ? (
                <KnobTape
                  usage={props.contextWindow}
                  warningPercent={props.contextWarningPercent}
                  length={tapeLength(place)}
                />
              ) : null}
            </div>,
            document.body,
          )
        : null}
      {screenOn && place?.screen && shown
        ? createPortal(
            <KnobScreen
              rect={place.screen}
              knobRight={place.cx + MODEL_R + 20}
              closing={screenClosing}
              released={!held}
              cx={place.cx}
              cy={place.cy}
              tapeLength={tapeLength(place)}
              context={props.contextWindow}
              contextWarningPercent={props.contextWarningPercent}
              rollBack={rolledBack || screenClosing}
              badgeRight={place.cx - KNOB_SHIFT_X + 26}
              onClosed={() => {
                setScreenOn(false);
                setScreenClosing(false);
              }}
              aim={shown}
              flips={flips}
              effort={effort}
              models={models}
              providerName={props.providerName}
              labels={{
                speed: gt`Speed`,
                cost: gt`Cost`,
                effort: gt`Effort`,
                model: gt`Model`,
              }}
            />,
            document.body,
          )
        : null}
    </span>
  );
}

/** One scale of detents on the knob's upper arc: the aimed one is large, the set one violet. */
/**
 * One scale of detents. The one you're on wears a hollow ring, the one you're pointing at is a
 * large solid dot, and the scale you aren't turning dims back.
 */
function KnobScale(props: {
  radius: number;
  angles: ReadonlyArray<number>;
  current: number;
  aimed: number;
  /** Effort: the levels under the current one are faintly lit, so it still reads as a level. */
  filled?: boolean;
}) {
  if (props.angles.length === 0) return null;
  const first = props.angles[0] ?? 0;
  const last = props.angles.at(-1) ?? 0;
  const at = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return { x: props.radius * Math.sin(radians), y: -props.radius * Math.cos(radians) };
  };
  const start = at(first);
  const end = at(last);
  const turning = props.aimed >= 0;
  return (
    <g data-knob-scale={turning ? "turning" : ""}>
      <path
        d={`M ${start.x} ${start.y} A ${props.radius} ${props.radius} 0 ${last - first > 180 ? 1 : 0} 1 ${end.x} ${end.y}`}
        fill="none"
        data-knob-track=""
      />
      {props.angles.map((angle, index) => {
        const point = at(angle);
        const aimed = index === props.aimed;
        const current = index === props.current;
        const under = props.filled === true && index < props.current;
        return (
          <g key={angle}>
            {current ? (
              <circle cx={point.x} cy={point.y} r={6} fill="none" data-knob-current="" />
            ) : null}
            <circle
              cx={point.x}
              cy={point.y}
              r={aimed ? 4 : current ? 2.6 : 1.8}
              data-knob-detent={aimed ? "aimed" : current ? "current" : under ? "under" : ""}
            />
          </g>
        );
      })}
    </g>
  );
}

/** The composer's input, turned into the knob's screen: number, word, why, and for effort its speed and cost. */
function KnobScreen(props: {
  cx: number;
  cy: number;
  tapeLength: number;
  context: ContextWindowSnapshot | null;
  contextWarningPercent: number;
  /** The context bar rolls back into the badge: when you let go, or when the screen goes. */
  rollBack: boolean;
  rect: DOMRect;
  /** Where the knob's scales end; the readout starts to their right. */
  knobRight: number;
  closing: boolean;
  /** Once you let go, the screen pulls back off the badge's corner so the badge is seen coming back. */
  released: boolean;
  badgeRight: number;
  onClosed: () => void;
  aim: Aim;
  flips: number;
  effort: KnobEffort | null;
  models: ReadonlyArray<PickerModel>;
  providerName: string;
  labels: { speed: string; cost: string; effort: string; model: string };
}) {
  const isEffort = props.aim.ring === "effort";
  const count = isEffort ? (props.effort?.levels.length ?? 0) : props.models.length;
  const level = isEffort ? props.effort?.levels[props.aim.index] : null;
  const model = isEffort ? null : props.models[props.aim.index];
  const word = level?.label ?? model?.label ?? "";
  const why = isEffort ? (level?.description ?? "") : props.providerName;
  const share = count > 1 ? props.aim.index / (count - 1) : 1;
  const segments = (lit: number) => (
    <span className="flex gap-0.75">
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} data-knob-segment={index < lit ? "on" : ""} />
      ))}
    </span>
  );
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[139] flex items-center gap-4 overflow-hidden px-5 whitespace-nowrap"
      style={
        {
          left: props.rect.left + 5,
          top: props.rect.top + 5,
          width: props.rect.width - 10,
          height: props.rect.height - 10,
          paddingLeft: Math.max(20, props.knobRight - props.rect.left - 5),
          "--knob-left": `${Math.max(0, props.badgeRight - props.rect.left - 5)}px`,
        } as CSSProperties
      }
      data-knob-screen=""
      data-released={props.released ? "" : undefined}
      data-closing={props.closing ? "" : undefined}
      onAnimationEnd={(event) => {
        if (event.animationName === "raincode-knob-screen-out") props.onClosed();
      }}
    >
      <span className="shrink-0 leading-none" data-knob-number="">
        <span key={props.flips} className="inline-block" data-knob-flip="">
          {props.aim.index + 1}
        </span>
        <span data-knob-dim="">/{count}</span>
      </span>
      <span
        key={`w${props.flips}`}
        className="inline-block shrink-0"
        data-knob-word=""
        data-knob-flip=""
      >
        {word}
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 whitespace-normal" data-knob-why="">
        {why}
      </span>
      {isEffort ? (
        <span
          className="grid shrink-0 grid-cols-[auto_auto] items-center gap-x-2 gap-y-1.25"
          data-knob-meter=""
        >
          <span>{props.labels.speed}</span>
          {segments(Math.round(5 - 4 * share))}
          <span>{props.labels.cost}</span>
          {segments(Math.round(1 + 4 * share))}
        </span>
      ) : null}
      <span className="shrink-0" data-knob-tag="">
        {isEffort ? props.labels.effort : props.labels.model}
      </span>
      {props.context ? (
        <KnobContextLabel
          usage={props.context}
          left={props.cx + props.tapeLength - props.rect.left - 5}
          top={props.cy + TAPE_R - props.rect.top - 5}
          rollBack={props.rollBack}
        />
      ) : null}
    </div>
  );
}

/** How far the context ring unrolls: from under the knob to the middle of the composer. */
function tapeLength(place: { cx: number; screen: DOMRect | null }) {
  return place.screen ? Math.max(80, place.screen.left + place.screen.width / 2 - place.cx) : 200;
}

/**
 * The badge's context ring on the knob's rim, which peels open at the bottom and unrolls into a bar
 * out to the middle of the composer, like tape off a reel, and winds back up when you let go.
 */
function KnobTape(props: { usage: ContextWindowSnapshot; warningPercent: number; length: number }) {
  const used = Math.min(100, Math.max(0, props.usage.usedPercentage ?? 0));
  const heat = contextHeat(used, props.warningPercent);
  // Muted for the dark screen: slate at rest, warming to a soft monsoon at the warning, never full strength.
  const color = `color-mix(in oklch, var(--color-monsoon) ${Math.round(25 + 35 * heat)}%, #5c5b62)`;
  return (
    <svg
      viewBox={`${-DIAL_BOX / 2} ${-DIAL_BOX / 2} ${DIAL_BOX} ${DIAL_BOX}`}
      className="absolute inset-0 size-full overflow-visible"
      data-knob-tape=""
      style={{ "--knob-used": used } as CSSProperties}
    >
      <path d={TAPE_RING} pathLength={100} fill="none" data-knob-tape-ring="" />
      {used > 0 ? (
        <path
          d={TAPE_RING}
          pathLength={100}
          fill="none"
          data-knob-tape-ring="used"
          style={{ stroke: color }}
        />
      ) : null}
      <g
        data-knob-tape-line=""
        style={
          {
            transformOrigin: `0px ${TAPE_R}px`,
            "--tape-gap": `${TAPE_GAP}px`,
            "--tape-keep": (props.length - TAPE_GAP) / props.length,
          } as CSSProperties
        }
      >
        <line x1={0} y1={TAPE_R} x2={props.length} y2={TAPE_R} data-knob-tape-track="" />
        {used > 0 ? (
          <line
            x1={0}
            y1={TAPE_R}
            x2={(props.length * used) / 100}
            y2={TAPE_R}
            style={{ stroke: color }}
            data-knob-tape-fill=""
          />
        ) : null}
      </g>
    </svg>
  );
}

/** The context numbers at the unrolled bar's end. */
function KnobContextLabel(props: {
  usage: ContextWindowSnapshot;
  left: number;
  top: number;
  rollBack: boolean;
}) {
  const locale = useFormattingLocale();
  const used = props.usage.usedPercentage;
  const max = props.usage.maxTokens;
  const label = `${used === null ? "" : `${Math.round(Math.min(100, used))}% · `}${formatContextWindowTokens(props.usage.usedTokens, locale)}${max ? ` / ${formatContextWindowTokens(max, locale)}` : ""}`;
  return (
    <span
      className="absolute"
      style={{ left: props.left, top: props.top }}
      data-knob-context-label=""
      data-roll-back={props.rollBack ? "" : undefined}
    >
      {label}
    </span>
  );
}
