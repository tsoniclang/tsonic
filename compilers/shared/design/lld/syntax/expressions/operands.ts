/** [lld]
 * Data and work: Primary values, arrow inputs, call-angle trials and constructor targets
 * Excludes: ranking candidates
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";
import type { FunctionModifier } from "../tokens/modifier.js";
import { type ReadExpression } from "../grammar/types.js";
import { ArrowHead, type Operation } from "../grammar/precedence.js";

export function startsExpression(scanner: Scanner): boolean {
    design();
}

export function operand(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    open: Operation | null,
    reports: mut<Reports>,
): boolean {
    design();
}

export function callAngles(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    depth: uint32,
    reports: mut<Reports>,
): boolean {
    design();
}

export function construction(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    depth: uint32,
    read: ReadExpression,
    reports: mut<Reports>,
): boolean {
    design();
}

export class InputsAt implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly suspension: FunctionModifier | null;

    constructor(depth: uint32, suspension: FunctionModifier | null) {
        design();
    }
}

export function arrowInputs(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    at: InputsAt,
    read: ReadExpression,
): ArrowHead | null {
    design();
}
