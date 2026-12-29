import { design } from "../../design.js";
import type { Routine } from "../tree/routine.js";
import type { Symbols } from "./types.js";

export function control(symbols: Symbols, lines: mut<string[]>, row: Routine, indent: string, steps: boolean): void {
    design();
}
