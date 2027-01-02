import type { Type } from "../../tree/type.js";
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

/** [lld] A cleanup that stores the loan of its receiver cannot take a ref. Move the value into a cell, call with a loan of it, and put the value back before the fields end, on failure too. */
export function releaseHome(symbols: Symbols, type: Type, place: string, call: string): string {
    design();
}

export function hookPolicy(symbols: Symbols, row: HookPolicy): string[] {
    design();
}
