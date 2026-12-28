import { requireOptionalNativeModule } from "expo";
import { useEffect, useState } from "react";

const native = requireOptionalNativeModule<{
  readonly animateSidebarWidth?: (width: number) => Promise<void>;
}>("T3NativeControls");

/**
 * RainCode: the sidebar width to hand the split. When `slides`, UIKit animates to a new width
 * first and the split's own props follow, since setting them would make the column jump.
 */
export function useSlidingSidebarWidth(width: number | null, slides: boolean) {
  const [applied, setApplied] = useState(width);
  const sliding =
    slides && width !== null && applied !== null && native?.animateSidebarWidth !== undefined;
  if (!sliding && applied !== width) setApplied(width);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- runs UIKit's column animation, then lets the split's props catch up
  useEffect(() => {
    if (!sliding || width === applied) return;
    let current = true;
    const settle = () => {
      if (current) setApplied(width);
    };
    native.animateSidebarWidth!(width).then(settle, settle);
    return () => {
      current = false;
    };
  }, [sliding, width, applied]);
  return sliding ? applied : width;
}
