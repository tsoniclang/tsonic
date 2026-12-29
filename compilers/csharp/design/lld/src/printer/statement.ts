import { design } from "../../design.js";
import type { Routine } from "../tree/routine.js";
import { type Symbols } from "./types.js";
import { Label, type Statement } from "../tree/statement.js";

export function label(value: Label): string {
    design();
}
export const leaveWait = "} finally { if (!wasInterrupted && Interrupted) {";

export function extent(symbols: Symbols, slot: uint32): string {
    design();
}

export function statement(symbols: Symbols, row: Routine, value: Statement, callback: boolean): string {
    design();
}
