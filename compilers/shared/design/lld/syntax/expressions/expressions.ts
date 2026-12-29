/** [lld]
 * Data and work: Iterate pending operators and questions. Resume after a block arrow
 * Excludes: recursive descent along a flat chain
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";
import { type Operation } from "../grammar/precedence.js";
import type { ReadExpression } from "../grammar/types.js";

class Operator implements ImplicitlyCopyable {
    readonly form: Operation;
    readonly first: uint32;
    readonly start: uint32;
    readonly underQuestion: boolean;

    constructor(form: Operation, first: uint32, start: uint32, underQuestion: boolean) {
        design();
    }
}

class Question implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly start: uint32;

    constructor(first: uint32, start: uint32) {
        design();
    }
}

type Pending = Operator | Question;

export class Frames {
    directive: boolean;
    readonly outer: uint32;
    rows: List<Pending>;

    constructor(outer: uint32) {
        design();
    }
}

export function readExpression(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    frames: mut<Frames>,
    read: ReadExpression,
    reports: mut<Reports>,
): boolean {
    design();
}
