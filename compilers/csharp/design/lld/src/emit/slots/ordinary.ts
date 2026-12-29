import { design } from "../../../design.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Routine } from "../../tree/routine.js";
import type { Expression } from "../../tree/expression.js";

export function direct(value: Expression): boolean {
    design();
}

export function localForms(row: mut<Routine>, hits: Uint32Vector, skip: mut<Set<uint32>>): void {
    design();
}
