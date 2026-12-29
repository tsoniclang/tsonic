import { design } from "../../../design.js";
import type { Adapter } from "../../tree/binding.js";
import { type Symbols } from "../types.js";

export function printRuntime(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    design();
}
