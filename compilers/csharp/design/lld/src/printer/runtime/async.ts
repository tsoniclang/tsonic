import { design } from "../../../design.js";
import type { Routine } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { type Symbols } from "../types.js";

export function activation(symbols: Symbols, lines: mut<string[]>, row: Routine, outcome: Type): void {
    design();
}
