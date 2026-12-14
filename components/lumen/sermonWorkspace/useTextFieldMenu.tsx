"use client";

import { useState } from "react";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { ContextMenu, menuPositionOf, type MenuEntry, type MenuPosition } from "./ContextMenu";
import { textEditEntries } from "./slideCommands";

// The desktop app has no built-in right-click menu, so text fields get Cut, Copy, Paste and Select All from this.
export function useTextFieldMenu() {
  const [fieldMenu, setFieldMenu] = useState<{ entries: MenuEntry[]; position: MenuPosition } | null>(null);

  const onContextMenu = (mouseEvent: React.MouseEvent) => {
    const target = mouseEvent.target as HTMLElement;
    const isTextField = (target instanceof HTMLInputElement && /^(text|search|number|)$/.test(target.type)) || target instanceof HTMLTextAreaElement;
    if (!isTextField || !getElectronDisplay() || mouseEvent.defaultPrevented) return;
    mouseEvent.preventDefault();
    setFieldMenu({ entries: textEditEntries(target), position: menuPositionOf(mouseEvent) });
  };

  const element = fieldMenu && (
    <ContextMenu label="Text" position={fieldMenu.position} entries={fieldMenu.entries} onClose={() => setFieldMenu(null)} />
  );

  return { onContextMenu, element };
}
