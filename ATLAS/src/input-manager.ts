import { isGamepadEvent } from "./gamepad.ts";

export type InputSurface = "archive" | "viewer";
type InputScope = InputSurface | "modal" | "inactive";

type Shortcut =
  | { action: "lane"; index: number }
  | { action: "stepLane" | "stepFile"; direction: 1 | -1 }
  | { action: "search" | "saved" | "open" };

export function archiveShortcut(event: KeyboardEvent): Shortcut | undefined {
  switch (event.key) {
    case "/": return { action: "search" };
    case "Home": return isGamepadEvent(event) ? { action: "saved" } : undefined;
    case "ArrowLeft": return { action: "stepLane", direction: -1 };
    case "ArrowRight": return { action: "stepLane", direction: 1 };
    case "ArrowUp": return { action: "stepFile", direction: -1 };
    case "ArrowDown": return { action: "stepFile", direction: 1 };
    case "Enter": return { action: "open" };
  }
  if (/^[1-5]$/.test(event.key)) return { action: "lane", index: Number(event.key) - 1 };
}

export class InputManager {
  private readonly keyboard: Document;
  private readonly currentScope: () => InputScope;
  private readonly onKeyDown: (event: KeyboardEvent) => void;

  constructor(
    keyboard: Document,
    currentScope: () => InputScope,
    handleKey: (event: KeyboardEvent) => void,
  ) {
    this.keyboard = keyboard;
    this.currentScope = currentScope;
    this.onKeyDown = event => {
      const scope = this.currentScope();
      // The viewer handles its keys on its own root, before bubbling here.
      if (scope === "inactive" || scope === "viewer") return;
      handleKey(event);
    };
    this.keyboard.addEventListener("keydown", this.onKeyDown);
  }

  allowsPointer(surface: InputSurface) {
    return this.currentScope() === surface;
  }

  dispose() {
    this.keyboard.removeEventListener("keydown", this.onKeyDown);
  }
}
