import { design } from "../../design.js";
import { MachineUnit } from "../tree/expression.js";
import { type Symbols } from "./types.js";
import type { Type } from "../tree/type.js";
import { type Expression, Invoke, type Operand, Reference } from "../tree/expression.js";

export function operand(symbols: Symbols, value: Operand): string {
    design();
}

export function projection(symbols: Symbols, base: string, value: Reference): string {
    design();
}

export function invocation(symbols: Symbols, value: Invoke, entry: string): string {
    design();
}

export function machine(symbols: Symbols, value: MachineUnit, site: string, kept: boolean): string {
    design();
}

/** [lld] Render composed native operands from the active routine in Symbols, parenthesizing by precedence and associativity. */
export function expression(symbols: Symbols, value: Expression, site: string): string {
    design();
}

export function tagged(type: Type, armIndex: uint32, value: string): string {
    design();
}
