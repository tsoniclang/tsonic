import { design } from "../../../design.js";
import type { Routine } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { type Symbols } from "../types.js";

/** [lld] Render the chosen ready outcome, native async method, ordinary iterator or gated producer. No readiness or lifetime decision occurs here. */
export function activation(symbols: Symbols, lines: mut<string[]>, row: Routine, outcome: Type): void {
    design();
}
