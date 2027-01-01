import { design } from "../../design.js";
import type { Reference } from "../tree/expression.js";
import { type Symbols } from "./types.js";

/** [lld] A lent module declaration already owns its stable cell. Retain that cell directly. Resolve every Loan receiver against the current scope. */
export function retainedPlace(symbols: Symbols, value: Reference): string {
    design();
}

/** [lld] A proven reference and a release place share this renderer without conversion to a wider operand. A lent reference is the existing typed place. Keep cell, arm, nullable and field selection intact. */
export function referenceCode(symbols: Symbols, value: Reference): string {
    design();
}

/** [lld] Render every component of the selected reference path from its base through the last operation. */
function projection(symbols: Symbols, base: string, value: Reference): string {
    design();
}
