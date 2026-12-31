import { design } from "../../design.js";
import type { Notes } from "../tree/item.js";

/** [lld] Use documentation delimiters only where C# accepts a documentation comment. Indent each line. */
export function leading(lines: mut<string[]>, notes: Notes, indent: string, declaration: boolean): void {
    design();
}

/** [lld] Add the first line after its statement and continue at the same indentation. */
export function trailing(notes: Notes, indent: string): string {
    design();
}
