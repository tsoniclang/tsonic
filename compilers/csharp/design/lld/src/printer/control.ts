import { design } from "../../design.js";
import type { Routine } from "../tree/routine.js";
import type { Symbols } from "./types.js";

/** [lld] Render native children of the requested block in insertion order. Use a work stack for arbitrary nesting. */
export function control(symbols: Symbols, lines: mut<string[]>, row: Routine, indent: string, block: uint32): void {
    design();
}
