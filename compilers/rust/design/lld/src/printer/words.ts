/** [lld]
 * Owns: Character and text literal escapes.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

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

export function textValue(out: mut<Writer>, row: TextValue): void {
    design();
}

export function byteStep(out: mut<Writer>, text: string, row: ByteStep): void {
    design();
}

export function narrow(out: mut<Writer>, byte: boolean, site: string, propagate: boolean): void {
    design();
}
