/** [lld]
 * Owns: Character and text literal escapes.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import type { Id } from "@base/identity/id";
import type { Tree } from "../tree/tree.js";
import type { Template, Expression } from "../tree/expression.js";
import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { ByteStep, TextValue } from "../tree/expression.js";
import type { Writer } from "./writer.js";

export function character(scalar: uint32): string {
    design();
}

export function quote(out: mut<Writer>, text: string): void {
    design();
}

/** [lld] Print a literal directly for a read. Materialize a String only for an owner. */
export function textValue(out: mut<Writer>, row: TextValue): void {
    design();
}

export function byteStep(out: mut<Writer>, text: string, row: ByteStep): void {
    design();
}

export function narrow(out: mut<Writer>, byte: boolean, propagate: boolean): void {
    design();
}

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

/** [lld] A list of text values needs only the runtime join with each input lent once. Scalar interpolation evaluates the tuple once. Indent storage sizing, formatting and conversion on separate lines. Keep the checked byte bound and move the finished buffer. */
export function template(out: mut<Writer>, tree: Tree, row: Template, render: Print): void {
    design();
}
