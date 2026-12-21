import { FolderIcon, FolderOpenIcon, KeyRoundIcon, PaperclipIcon, PlusIcon } from "lucide-react";
import { T, useGT } from "gt-react";

import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";

/** RainCode: one quiet "Add" pill in the composer for attaching files or opening a folder. */
export function ComposerAddMenu(props: {
  readonly onAttachFiles: () => void;
  /** Present when a local folder can be attached as context. */
  readonly onAttachFolder?: (() => void) | undefined;
  /** Present when the environment can keep a key out of chat. */
  readonly onAddSecret?: (() => void) | undefined;
  readonly onOpenFolder: () => void;
}) {
  const gt = useGT();
  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            data-composer-add=""
            aria-label={gt`Add files or a folder`}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full ps-2 pe-2.5 text-xs text-muted-foreground ring-1 ring-border transition-colors ring-inset hover:text-foreground data-popup-open:text-foreground"
          />
        }
      >
        <PlusIcon aria-hidden className="size-3" />
        {gt({ context: "button that opens a menu to attach files or open a folder" })`Add`}
      </MenuTrigger>
      <MenuPopup align="start" side="top">
        <MenuItem onClick={props.onAttachFiles}>
          <PaperclipIcon aria-hidden />
          {gt`Attach files`}
        </MenuItem>
        {props.onAttachFolder ? (
          <MenuItem onClick={props.onAttachFolder}>
            <FolderIcon aria-hidden />
            {gt`Attach a folder`}
          </MenuItem>
        ) : null}
        {props.onAddSecret ? (
          <MenuItem onClick={props.onAddSecret}>
            <KeyRoundIcon aria-hidden />
            <T context="attach menu item, opens a dialog to add an API key or password to the message">
              Secret…
            </T>
          </MenuItem>
        ) : null}
        <MenuItem onClick={props.onOpenFolder}>
          <FolderOpenIcon aria-hidden />
          {gt`Open a folder`}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}
