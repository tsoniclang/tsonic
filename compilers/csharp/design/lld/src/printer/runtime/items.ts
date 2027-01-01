import { design } from "../../design.js";
import { type Choice, type ItemPolicy, type HookPolicy } from "../../tree/choice.js";
import type { Tree } from "../../tree/tree.js";
import { type Symbols } from "../types.js";

export function choiceInterface(symbols: Symbols, row: Choice, tree: Tree): string[] {
    design();
}

export function itemPolicy(symbols: Symbols, row: ItemPolicy, tree: Tree): string[] {
    design();
}

export function hookPolicy(symbols: Symbols, row: HookPolicy): string[] {
    design();
}
