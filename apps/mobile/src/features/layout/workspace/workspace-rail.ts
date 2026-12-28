import { useDeviceType } from "../../../native/native-layout-metrics";
import { useAdaptiveWorkspaceLayout } from "../adaptive-workspace-context";

/** RainCode: the strip down an iPad's left edge, with the tabs at its foot on every page. */
export const WORKSPACE_RAIL = { width: 66, barWidth: 50, key: 42, keyGap: 4, inset: 4 } as const;
/** Between the tabs and compose, in the rail and the phone's dock. */
export const DOCK_GAP = 8;

export function useWorkspaceRail(): boolean {
  const deviceType = useDeviceType();
  const { layout } = useAdaptiveWorkspaceLayout();
  return deviceType === "pad" && layout.usesSplitView;
}

export const workspaceRailBarHeight = (tabCount: number) =>
  tabCount * (WORKSPACE_RAIL.key + WORKSPACE_RAIL.keyGap) -
  WORKSPACE_RAIL.keyGap +
  WORKSPACE_RAIL.inset * 2;

/** Just clear of the home indicator. */
export const workspaceDockBottom = (bottomInset: number) => Math.max(12, bottomInset - 6);

/** How far up from the bottom edge the rail's tabs and compose reach. */
export const workspaceRailDockClearance = (tabCount: number, bottomInset: number) =>
  workspaceDockBottom(bottomInset) +
  WORKSPACE_RAIL.barWidth +
  DOCK_GAP +
  workspaceRailBarHeight(tabCount);
