import { design } from "../../design.js";
import type { Reference } from "../tree/expression.js";
import { type Symbols } from "./types.js";

/** [lld] A lent module declaration already owns its stable cell. Retain that cell directly. */
export function retainedPlace(symbols: Symbols, value: Reference): string {
    design();
}
