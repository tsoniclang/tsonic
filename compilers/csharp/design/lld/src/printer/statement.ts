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
/** [lld] A backing on a byref local names an evaluated loan descriptor. Only a backed owner creates a new Cell. A labelled C# loop transfer uses goto. The control writer places the named break destination after the loop and the continue destination before its advance or test. */
export function statement(symbols: Symbols, row: Routine, value: Statement): string {
    design();
}
