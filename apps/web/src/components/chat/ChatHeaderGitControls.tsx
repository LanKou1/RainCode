import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EditorId } from "@t3tools/contracts/editor";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ResolvedKeybindingsConfig } from "@t3tools/contracts/keybindings";
import { useGT } from "gt-react";
import { GitBranchIcon } from "lucide-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";
import GitActionsControl from "../GitActionsControl";
import { shortcutLabelForCommand } from "../../keybindings";
import { resolveChangesTotals } from "../GitActionsControl.logic";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { DiffStatLabel } from "./DiffStatLabel";
import { OpenInPicker } from "./OpenInPicker";

export interface ChatHeaderGitProps {
  gitCwd: string;
  projectName: string;
  keybindings: ResolvedKeybindingsConfig;
  availableEditors: ReadonlyArray<EditorId>;
  showOpenInPicker: boolean;
  onOpenChanges: () => void;
}

/**
 * The thread's branch, changes, Git actions and editor beside the panel toggles. It reads the
 * status the chat view already subscribes to; its items drop as `@container/header-actions` narrows.
 */
export const ChatHeaderGitControls = memo(function ChatHeaderGitControls({
  environmentId,
  threadRef,
  gitCwd,
  projectName,
  keybindings,
  availableEditors,
  showOpenInPicker,
  onOpenChanges,
}: ChatHeaderGitProps & { environmentId: EnvironmentId; threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const { data: status } = useEnvironmentQuery(
    vcsEnvironment.status({ environmentId, input: { cwd: gitCwd } }),
  );
  if (status?.isRepo !== true) return null;
  const totals = resolveChangesTotals(status);
  const hasChanges = totals !== null && (totals.insertions > 0 || totals.deletions > 0);
  const branch = status.refName;

  return (
    <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {branch ? (
        <SharedTooltipTrigger
          render={
            <span className="hidden min-w-0 items-center gap-1 @2xl/header-actions:inline-flex" />
          }
          label={branch}
        >
          <GitBranchIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="max-w-40 truncate">{branch}</span>
        </SharedTooltipTrigger>
      ) : null}
      {hasChanges ? (
        <SharedTooltipTrigger
          render={
            <Button
              type="button"
              size="xs"
              variant="ghost"
              aria-label={gt`Review changes`}
              onClick={onOpenChanges}
            />
          }
          label={gt`Review changes`}
        >
          <DiffStatLabel
            additions={totals.insertions}
            deletions={totals.deletions}
            layout="inline"
          />
        </SharedTooltipTrigger>
      ) : null}
      <div className="hidden @lg/header-actions:flex">
        <GitActionsControl
          displayMode="toolbar"
          showChanges={false}
          gitCwd={gitCwd}
          name={projectName}
          activeThreadRef={threadRef}
        />
      </div>
      {showOpenInPicker ? (
        <div className="hidden @3xl/header-actions:flex">
          <OpenInPicker
            openFavoriteEditorShortcutLabel={shortcutLabelForCommand(
              keybindings,
              "editor.openFavorite",
            )}
            environmentId={environmentId}
            availableEditors={availableEditors}
            openInCwd={gitCwd}
            enableShortcut={false}
          />
        </div>
      ) : null}
      <span
        aria-hidden
        className={cn("ms-1 h-4 w-px bg-border", !hasChanges && "hidden @lg/header-actions:block")}
      />
    </div>
  );
});
