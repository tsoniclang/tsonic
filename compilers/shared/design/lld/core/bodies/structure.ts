/** [lld]
 * Owns: Identity of a typed evaluation, its semantic phases and its enclosing scope
 * Excludes: Operation numbers, syntax identities and any target layout
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";

// Allocate a fresh owner for each build, relocation and selected body/domain.
// Positions are dense within their family. Compare the owner before indexing.

export class BodyStamp implements ImplicitlyCopyable {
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

export class StatementRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

export class ExpressionRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

export class BindingRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

export class ScopeRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

export type Occurrence = StatementRef | ExpressionRef;

export class Point implements ImplicitlyCopyable {
    readonly node: Occurrence;
    readonly phase: uint32;

    constructor(node: Occurrence, phase: uint32) {
        design();
    }
}

// The field or index on the parent gives the child role. A phase position
// disambiguates repeated work of the same kind at that one occurrence.

export class Enter implements ImplicitlyCopyable {}

export class SelectPlace implements ImplicitlyCopyable {}

export class Observe implements ImplicitlyCopyable {}

export class Check implements ImplicitlyCopyable {}

export class Convert implements ImplicitlyCopyable {}

export class Acquire implements ImplicitlyCopyable {}

export class Activate implements ImplicitlyCopyable {}

export class Handoff implements ImplicitlyCopyable {}

export class Invoke implements ImplicitlyCopyable {}

export class Install implements ImplicitlyCopyable {}

export class Test implements ImplicitlyCopyable {}

export class Request implements ImplicitlyCopyable {}

export class Deliver implements ImplicitlyCopyable {}

export class Suspend implements ImplicitlyCopyable {}

export class Resume implements ImplicitlyCopyable {}

export class Close implements ImplicitlyCopyable {}

export class Leave implements ImplicitlyCopyable {}

export class Complete implements ImplicitlyCopyable {}

export class ProofOnly implements ImplicitlyCopyable {}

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
