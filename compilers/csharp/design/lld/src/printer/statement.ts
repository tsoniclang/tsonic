import { design } from "../../design.js";
import type { Routine } from "../tree/routine.js";
import { type Symbols } from "./types.js";
import { Label, type Statement } from "../tree/statement.js";

export function label(value: Label): string {
    design();
}

export function extent(symbols: Symbols, slot: uint32): string {
    design();
}

/** [lld] Print one C# statement or compound header. Children belong to control. */
export function statement(symbols: Symbols, row: Routine, value: Statement): string {
    design();
}
