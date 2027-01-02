/** [lld]
 * Owns: The verified bodies of a group with their `Ways`, and its ranges of constants, closures and conversions
 * Excludes: Checking syntax
 */

import type { PairIndex } from "../base/identity/pair-index.js";
import { design } from "../design.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { Arena } from "../base/identity/arena.js";
import type { Body } from "../core/bodies/body.js";
import { type Constant } from "../core/storage/constant.js";
import { type ExternalId, type InstanceId } from "../core/storage/key.js";
import type { Run, DirectRows } from "../core/storage/run.js";
import type { Verified } from "../core/bodies/verified.js";
import type { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { type Part } from "./part.js";
import { type Question, undecided } from "./question.js";

export class GroupCode {
    constructor(codes: owned<List<Verified>>, known: owned<List<Ways>>) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): borrow<Verified, this> {
        design();
    }

    ways(position: uint32): borrow<Ways, this> {
        design();
    }

    take(this: mut<GroupCode>): Verified {
        design();
    }
}

export class Conversion implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly type: TypeId;
    readonly site: Span;

    constructor(target: InstanceId | ExternalId, type: TypeId, site: Span) {
        design();
    }
}

export class Range implements ImplicitlyCopyable {
    readonly closures: uint32;
    readonly constants: Run<Constant, DirectRows>;
    readonly conversions: Run<Conversion, DirectRows>;

    constructor(closures: uint32, constants: Run<Constant, DirectRows>, conversions: Run<Conversion, DirectRows>) {
        design();
    }
}

export function varies(types: Types, bodies: List<Body>, constants: Arena<Constant>, first: uint32): boolean {
    design();
}

export class Template {
    readonly whole: Part;
    readonly range: Range;
    /** [lld] Ask again for a type partition or a choice whose truth can depend
     * on a static argument, including an integer used through a comparison. */
    readonly undecided: boolean;

    constructor(types: Types, whole: owned<Part>, constants: Arena<Constant>, range: Range) {
        design();
    }

    /**
     * [lld] Select a narrower part only when a decision changed. Reusing whole as the input still requires
     * substitution with fresh owners on every build, including identity applications and operand expansions.
     */
    /** [lld] Keep only the recorded answers to type tests. Reuse the original selection walk
     * with no closed substitutions. Return a projection with positions in the whole template. */
    replay(
        decisions: PairIndex,
        constants: Arena<Constant>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): Part | null {
        design();
    }

    part<Q extends Question>(
        question: mut<Q>,
        constants: Arena<Constant>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): Part | null {
        design();
    }
}

/**
 * [lld] Consume the proved group once. Select the whole template with its actual closure range and constant
 * slice, using the project's stamps for tidy. The caller constructs Template from this part, types and range.
 * Retain paths for selection only. No Verified object crosses into a new closed instance.
 */
export function templatePart(
    input: owned<GroupCode>,
    constants: Arena<Constant>,
    range: Range,
    reports: mut<Reports>,
    stamps: mut<BodyStamps>,
): Part | null {
    design();
}
