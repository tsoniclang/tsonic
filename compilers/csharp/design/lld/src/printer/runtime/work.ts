import { design } from "../../design.js";
import type { Routine } from "../../tree/routine.js";
import { type Symbols } from "../types.js";

/** [lld] Enter the body before anything of it is printed. Its ends read the executor and the names from the entered body. */
function begin(symbols: mut<Symbols>, row: Routine, home: uint32 | null): void {
    design();
}

/** [lld] Keep the environment part internal to match the capture declaration. An independent action stays private. */
export function work(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, environment: boolean): void {
    design();
}

/** [lld] Pending.Error is a nullable fault field initialized to null on both runtime construction paths. Run the selected release policy, clear its whole receiver once and then propagate any collected error. */
export function policy(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    design();
}

export function ending(symbols: mut<Symbols>, row: Routine, home: uint32 | null): string[] {
    design();
}

/** [lld] Print pending actions without lexical function ownership. Resolve support types in the declaration file. */
function body(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    design();
}
