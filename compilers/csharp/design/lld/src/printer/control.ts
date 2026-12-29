import { design } from "../../design.js";
import type { Routine } from "../tree/routine.js";
import type { Symbols } from "./types.js";

/** [lld] Render native children of the requested block in insertion order. Use a work stack for arbitrary nesting. */
export function control(symbols: Symbols, lines: mut<string[]>, row: Routine, indent: string, block: uint32): void {
    design();
}

/** [lld] Print each root action of an iterative release under its own pending.Advance case with a terminating break. */
export function actions(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    design();
}

/** [lld] One native statement to print, or literal syntax already determined by its parent. */
class Piece {
    readonly indent: string;
    readonly text: string;
    readonly node: uint32 | null;
    constructor(indent: string, text: string, node: uint32 | null) {
        design();
    }
}

/** [lld] Drain the printer stack for a whole method, one release action, or an embedded control structure. */
function render(symbols: Symbols, lines: mut<string[]>, row: Routine, stack: mut<Piece[]>): void {
    design();
}

/** [lld] Insert a requested continue destination immediately before a step and otherwise at the body end. */
function pushNodes(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    design();
}
