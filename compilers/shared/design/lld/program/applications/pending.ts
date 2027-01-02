/** [lld]
 * Owns: Keep an applied group with the selected Ways of each retained body, align bodies with effects and constants,
 *   solve the call graph
 * Excludes: Selecting an instance
 */

import { design } from "../../design.js";
import type { Ways } from "../../core/bodies/ways.js";
import type { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import { type InstanceId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type Effects } from "../../verify/effects/effects.js";
import type { Demand } from "./demand.js";

export class Facts {
    readonly headers: borrow<Headers, headers>;
    readonly demand: borrow<Demand, demand>;

    constructor(headers: Headers, demand: Demand) {
        design();
    }
}

export class Projected {
    // Only a requested inspection keeps this completed substitution until publication.
    relocation: PairIndex | null;
    /** [lld] A replay uses the closure keys of the symbolic group. The surviving arrows
     * need not be consecutive. Null for an ordinary contiguous group. */
    arrows: Uint32Vector | null;
    bodies: List<Body>;
    readonly ways: List<Ways> | null;
    readonly omissions: uint32;

    constructor(bodies: owned<List<Body>>, ways: owned<List<Ways> | null>, omissions: uint32) {
        design();
    }
}

export function direct(bodies: owned<List<Body> | null>): Projected | null {
    design();
}

export class Group {
    readonly instance: InstanceId;
    readonly first: uint32;
    projected: Projected;

    constructor(instance: InstanceId, first: uint32, bodies: owned<Projected>) {
        design();
    }
}

export class Pending {
    aliases: PairIndex;
    groups: List<Projected | null>;
    firsts: Uint32Vector;
    varied: Uint32Vector;
    published: uint32;

    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    add(this: mut<Pending>, first: uint32, bodies: owned<Projected | null>): void {
        design();
    }

    alias(this: mut<Pending>, representative: uint32): void {
        design();
    }

    take(this: mut<Pending>, position: uint32): Group | null {
        design();
    }

    effects(
        facts: Facts,
        constants: Arena<Constant>,
        hidden: Arena<Constant>,
        always: boolean,
        reports: mut<Reports>,
    ): Effects | null {
        design();
    }
}
