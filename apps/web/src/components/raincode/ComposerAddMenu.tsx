import { FolderIcon, PaperclipIcon, PlusIcon } from "lucide-react";
import { useGT } from "gt-react";

import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";

/** RainCode: one quiet "Add" pill in the composer for attaching files or opening a folder. */
export function ComposerAddMenu(props: {
  readonly onAttachFiles: () => void;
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
            aria-label={gt("Add files or a folder")}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full ps-2 pe-2.5 font-mono text-3xs tracking-widest text-muted-foreground uppercase ring-1 ring-border transition-colors ring-inset hover:text-foreground data-popup-open:text-foreground"
          />
        }
      >
        <PlusIcon aria-hidden className="size-3" />
        {gt("Add", { $context: "button that opens a menu to attach files or open a folder" })}
      </MenuTrigger>
      <MenuPopup align="start" side="top">
        <MenuItem onClick={props.onAttachFiles}>
          <PaperclipIcon aria-hidden />
          {gt("Attach files")}
        </MenuItem>
        <MenuItem onClick={props.onOpenFolder}>
          <FolderIcon aria-hidden />
          {gt("Open a folder")}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}
