/** [lld]
 * Owns: Identity of a typed evaluation, its semantic phases and its enclosing scope
 * Excludes: Operation numbers, syntax identities and any target layout
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";

/** [lld] Identifies one complete build or one selected body in one domain. */
export class BodyStamp implements ImplicitlyCopyable {
    /** [lld] Project-local number that survives no rebuild. */
    readonly serial: uint32;

    constructor(serial: uint32) {
        design();
    }
}

/** [lld] One project owns all stamp allocation. Rejected builds consume serials too. */
export class BodyStamps {
    constructor() {
        design();
    }

    /** [lld] Fail on exhaustion before reusing a serial. */
    next(this: mut<BodyStamps>): BodyStamp {
        design();
    }
}

/** [lld] Addresses a statement including an empty sequence. */
export class StatementRef implements ImplicitlyCopyable {
    /** [lld] Stamp of the enclosing body. */
    readonly owner: BodyStamp;
    /** [lld] Index in the statement column. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] Addresses one evaluation even if syntax was reused. */
export class ExpressionRef implements ImplicitlyCopyable {
    /** [lld] Stamp of the enclosing body. */
    readonly owner: BodyStamp;
    /** [lld] Index in the expression column. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] Identifies storage independently of name and shadowing. */
export class BindingRef implements ImplicitlyCopyable {
    /** [lld] Stamp of the enclosing body. */
    readonly owner: BodyStamp;
    /** [lld] Index in the binding column. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] Identifies one lexical or generated cleanup scope. */
export class ScopeRef implements ImplicitlyCopyable {
    /** [lld] Stamp of the enclosing body. */
    readonly owner: BodyStamp;
    /** [lld] Index in scope order. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] The statement or expression that owns a phase. */
export type Occurrence = StatementRef | ExpressionRef;

/** [lld] Compare family, body stamp and position. */
export function sameNode(left: Occurrence, right: Occurrence): boolean {
    design();
}

/** [lld] Names one semantic event without a proof instruction number. */
export class Point implements ImplicitlyCopyable {
    /** [lld] Evaluated construct. */
    readonly node: Occurrence;
    /** [lld] Position in that construct's ordered phases. */
    readonly phase: uint32;

    constructor(node: Occurrence, phase: uint32) {
        design();
    }
}

/** [lld] Compare points by body, occurrence kind, position and phase. */
export function samePoint(left: Point, right: Point): boolean {
    design();
}

/** [lld] Start a region before its first child. */
export class Enter implements ImplicitlyCopyable {}

/** [lld] Evaluate the base and selectors without fetching the value. */
export class SelectPlace implements ImplicitlyCopyable {}

/** [lld] Read the value before intervening effects can change it. */
export class Observe implements ImplicitlyCopyable {}

/** [lld] Perform a required check at its original fault site. */
export class Check implements ImplicitlyCopyable {}

/** [lld] Change representation or rights before the next use. */
export class Convert implements ImplicitlyCopyable {}

/** [lld] Take responsibility for an initialized value or part. */
export class Acquire implements ImplicitlyCopyable {}

/** [lld] Begin the previously selected access right. */
export class Activate implements ImplicitlyCopyable {}

/** [lld] Transfer responsibility from the caller to the callee. */
export class Handoff implements ImplicitlyCopyable {}

/** [lld] Enter the selected operation after handoff. */
export class Invoke implements ImplicitlyCopyable {}

/** [lld] Put the new value in its selected destination. */
export class Install implements ImplicitlyCopyable {}

/** [lld] Choose a child using the evaluated predicate. */
export class Test implements ImplicitlyCopyable {}

/** [lld] Ask for the next item or the initial producer entry. */
export class Request implements ImplicitlyCopyable {}

/** [lld] Accept a completed result or an offered item. */
export class Deliver implements ImplicitlyCopyable {}

/** [lld] Preserve the pending activation and its supports. */
export class Suspend implements ImplicitlyCopyable {}

/** [lld] Continue from a delivery without repeating the prefix. */
export class Resume implements ImplicitlyCopyable {}

/** [lld] Begin the checked closing transfer. */
export class Close implements ImplicitlyCopyable {}

/** [lld] Exit the region with the pending reason intact. */
export class Leave implements ImplicitlyCopyable {}

/** [lld] Mark normal completion of a value or construct. */
export class Complete implements ImplicitlyCopyable {}

/** [lld] Record a check that needs no emitted instruction. */
export class ProofOnly implements ImplicitlyCopyable {}

/** [lld] Name the semantic work at a point, including steps with no native counterpart. */
export type Phase =
    | Enter
    | SelectPlace
    | Observe
    | Check
    | Convert
    | Acquire
    | Activate
    | Handoff
    | Invoke
    | Install
    | Test
    | Request
    | Deliver
    | Suspend
    | Resume
    | Close
    | Leave
    | Complete
    | ProofOnly;
