import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ProviderDriverKind } from "@t3tools/contracts";
import { useGT, useLocale, useMessages } from "gt-react";
import { useId, useLayoutEffect, useRef } from "react";

import { formatContextWindowTokens } from "../../lib/contextWindow";
import { formatContextWindowCompactionMessage } from "./compaction.logic";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import {
  BADGE_CENTER,
  NAME_PATH,
  RING_RADIUS,
  RING_STROKE,
  arcPath,
  contextHeat,
  rideFrame,
  ringSpan,
} from "./ComposerModelBadge.logic";

const DOT_RADIUS = 10.6;

/**
 * Draws the ring between two angles. The used share fills from the name's left end, down and
 * across the bottom to the right, so it reads left to right.
 */
function paintRing(
  text: SVGTextElement,
  track: SVGPathElement | null,
  usedPath: SVGPathElement | null,
  usedPercent: number | null,
  from: number,
  to: number,
) {
  if (!track || !usedPath) return;
  const span = ringSpan(text.getComputedTextLength());
  const fillFrom = Math.max(from, span.end - (span.end - span.start) * ((usedPercent ?? 0) / 100));
  track.setAttribute("d", to - from > 0.5 ? arcPath(RING_RADIUS, from, to) : "");
  usedPath.setAttribute(
    "d",
    usedPercent !== null && to - fillFrom > 0.5 ? arcPath(RING_RADIUS, fillFrom, to) : "",
  );
}
const DOT_STEP_DEGREES = 20;

/**
 * The composer's model trigger face: the provider logo with the model name arced over it, the
 * effort level as dots under it, and the thread's context use as a ring. Picking a model plays
 * a one-shot entrance; nothing animates at rest.
 */
export function ComposerModelBadge(props: {
  driverKind: ProviderDriverKind;
  displayName: string;
  accentColor?: string | undefined;
  acpRegistryAgentId?: string | undefined;
  acpRegistryIconUrl?: string | undefined;
  name: string;
  /** Changes when a different model is picked; each change plays the entrance once. */
  modelKey: string;
  effort: { count: number; filled: number } | null;
  contextUsedPercent: number | null;
  contextWarningPercent: number;
  /** Shows a faint ghost of the name above the badge while it drops in. */
  preview: boolean;
}) {
  const id = useId();
  const textRef = useRef<SVGTextElement>(null);
  const textPathRef = useRef<SVGTextPathElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const trackRef = useRef<SVGPathElement>(null);
  const usedRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGGElement>(null);
  const ghostRef = useRef<SVGGElement>(null);
  const logoRef = useRef<HTMLSpanElement>(null);
  const shownKeyRef = useRef<string | null>(null);
  const animatingRef = useRef(false);

  const used = props.contextUsedPercent;
  const heat = used === null ? 0 : contextHeat(used, props.contextWarningPercent);
  const usedColor = `color-mix(in oklch, var(--color-monsoon) ${Math.round(heat * 100)}%, var(--muted-foreground))`;
  const usedPercentRef = useRef(used);

  // Every render: the ring's gap depends on the rendered name's width, which only the DOM knows,
  // and the badge only re-renders when the picker's props change.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the rendered name to size the ring's gap around it
  useLayoutEffect(() => {
    usedPercentRef.current = used;
    const text = textRef.current;
    if (!text || animatingRef.current) return;
    const span = ringSpan(text.getComputedTextLength());
    paintRing(text, trackRef.current, usedRef.current, used, span.start, span.end);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays the one-shot entrance on the SVG when a different model is picked; the first render and reduced motion skip it
  useLayoutEffect(() => {
    const isNewModel = shownKeyRef.current !== null && shownKeyRef.current !== props.modelKey;
    shownKeyRef.current = props.modelKey;
    const text = textRef.current;
    const path = pathRef.current;
    const textPath = textPathRef.current;
    if (!isNewModel || !text || !path || !textPath) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The logo spins once while the name drops through an invisible line at the badge's top
    // edge and rides the loop into place; the ring trails it.
    const nameLength = text.getComputedTextLength();
    const ring = (from: number, to: number) =>
      paintRing(text, trackRef.current, usedRef.current, usedPercentRef.current, from, to);
    const settle = () => {
      path.setAttribute("d", NAME_PATH);
      textPath.setAttribute("startOffset", "50%");
      clipRef.current?.removeAttribute("mask");
      ghostRef.current?.setAttribute("display", "none");
      if (logoRef.current) logoRef.current.style.rotate = "";
    };
    clipRef.current?.setAttribute("mask", `url(#${id}-clip)`);
    ghostRef.current?.removeAttribute("display");
    animatingRef.current = true;
    let frameId = 0;
    const startedAt = performance.now();
    const step = (now: number) => {
      const frame = rideFrame(now - startedAt, nameLength);
      if (frame.startOffset === null) settle();
      else {
        path.setAttribute("d", frame.track);
        textPath.setAttribute("startOffset", frame.startOffset.toFixed(2));
        if (logoRef.current) logoRef.current.style.rotate = `${frame.logoDegrees}deg`;
      }
      ring(frame.ring.from, frame.ring.to);
      if (frame.done) animatingRef.current = false;
      else frameId = requestAnimationFrame(step);
    };
    step(startedAt);
    return () => {
      cancelAnimationFrame(frameId);
      settle();
      animatingRef.current = false;
      const span = ringSpan(text.getComputedTextLength());
      ring(span.start, span.end);
    };
  }, [id, props.modelKey]);

  const dots = props.effort;
  const firstDot = dots ? 90 + ((dots.count - 1) * DOT_STEP_DEGREES) / 2 : 0;

  return (
    <span data-composer-model-badge className="relative block size-9.5 shrink-0" aria-hidden>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full overflow-visible">
        <defs>
          <mask
            id={`${id}-clip`}
            maskUnits="userSpaceOnUse"
            x="-60"
            y="-60"
            width="160"
            height="160"
          >
            <rect x="-60" y="-0.5" width="160" height="100" className="fill-white" />
          </mask>
          <linearGradient
            className="text-white"
            id={`${id}-fade`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="-12"
            x2="0"
            y2="0"
          >
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="1" stopColor="currentColor" stopOpacity={props.preview ? 0.35 : 0} />
          </linearGradient>
          <mask
            id={`${id}-ghost`}
            maskUnits="userSpaceOnUse"
            x="-60"
            y="-60"
            width="160"
            height="160"
          >
            <rect x="-60" y="-60" width="160" height="59.5" fill={`url(#${id}-fade)`} />
          </mask>
          <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.6" />
          </filter>
        </defs>
        <path ref={pathRef} id={`${id}-path`} d={NAME_PATH} fill="none" />
        <g ref={ghostRef} display="none" mask={`url(#${id}-ghost)`} filter={`url(#${id}-blur)`}>
          <use href={`#${id}-name`} />
        </g>
        <g ref={clipRef}>
          <text
            ref={textRef}
            id={`${id}-name`}
            className="fill-muted-foreground font-semibold tracking-wide"
            fontSize="7.9"
            textAnchor="middle"
          >
            <textPath ref={textPathRef} href={`#${id}-path`} startOffset="50%">
              {props.name}
            </textPath>
          </text>
        </g>
        {dots
          ? Array.from({ length: dots.count }, (_, index) => {
              const radians = ((firstDot - index * DOT_STEP_DEGREES) * Math.PI) / 180;
              return (
                <circle
                  key={index}
                  cx={BADGE_CENTER + DOT_RADIUS * Math.cos(radians)}
                  cy={BADGE_CENTER + DOT_RADIUS * Math.sin(radians)}
                  r="1.3"
                  className={
                    index < dots.filled ? "fill-muted-foreground" : "fill-muted-foreground/25"
                  }
                />
              );
            })
          : null}
        <path
          ref={trackRef}
          fill="none"
          strokeWidth={RING_STROKE}
          className="stroke-muted-foreground/20"
        />
        <path
          ref={usedRef}
          fill="none"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          style={{ stroke: usedColor }}
        />
      </svg>
      <span
        ref={logoRef}
        className="absolute top-1/2 left-1/2 flex size-3 -translate-1/2 items-center justify-center"
        style={dots ? { marginTop: "-1.5px" } : undefined}
      >
        <ProviderInstanceIcon
          driverKind={props.driverKind}
          displayName={props.displayName}
          accentColor={props.accentColor}
          acpRegistryAgentId={props.acpRegistryAgentId}
          acpRegistryIconUrl={props.acpRegistryIconUrl}
          className="size-3"
          iconClassName="size-3"
        />
      </span>
    </span>
  );
}

/** The badge's tooltip: the context window spelled out, in the thread details panel's words. */
export function ContextWindowDetails({ usage }: { readonly usage: ContextWindowSnapshot }) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const maxTokens = usage.maxTokens != null && usage.maxTokens > 0 ? usage.maxTokens : null;
  const used =
    maxTokens !== null && usage.usedPercentage !== null
      ? Math.round(Math.max(0, Math.min(100, usage.usedPercentage)))
      : null;
  const threshold = usage.autoCompactThreshold ?? null;
  return (
    <>
      <span className="text-foreground">
        {used !== null
          ? gt("Context: {used}% used", { used })
          : gt("Context: {usedTokens} tokens used", {
              usedTokens: formatContextWindowTokens(usage.usedTokens),
            })}
      </span>
      {maxTokens !== null ? (
        <span className="text-muted-foreground">
          {gt("{used} of {max} tokens", {
            used: usage.usedTokens.toLocaleString(locale),
            max: maxTokens.toLocaleString(locale),
          })}
        </span>
      ) : null}
      {threshold !== null && threshold > 0 ? (
        <span className="text-muted-foreground">
          {formatContextWindowCompactionMessage(threshold, m)}
        </span>
      ) : null}
    </>
  );
}
