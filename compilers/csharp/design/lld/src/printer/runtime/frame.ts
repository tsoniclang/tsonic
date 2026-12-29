import { design } from "../../../design.js";
import type { RootCalls } from "../../tree/tree.js";
import type { Symbols } from "../types.js";

export function frameMethod(symbols: Symbols, root: RootCalls): string[] {
    design();
}
