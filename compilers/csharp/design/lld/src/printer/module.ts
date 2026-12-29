import { design } from "../../design.js";
import { Symbols } from "./types.js";
import type { Routine } from "../tree/routine.js";
import type { Tree } from "../tree/tree.js";

export function programScope(runtime: boolean): string {
    design();
}

export class Part {
    sites: boolean;
    members: string[];
    readonly source: uint32 | null;
    readonly index: uint32;
    lines: string[];
    constructor(source: uint32 | null, index: uint32) {
        design();
    }
    text(runtime: boolean): string {
        design();
    }
}

export function printModule(symbols: mut<Symbols>, tree: Tree, faults: boolean): Part[] {
    design();
}

/** [lld] Write a local async function when the runtime execution suffices and no reference will cross a wait. */
function localTask(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    design();
}
