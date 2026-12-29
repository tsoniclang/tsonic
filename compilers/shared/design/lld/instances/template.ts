/** [lld]
 * Owns: The verified bodies of a group with their `Ways`, and its ranges of constants, closures and conversions
 * Excludes: Checking syntax
 */

import { design } from "../design.js";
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
    readonly undecided: boolean;

    constructor(types: Types, whole: owned<Part>, constants: Arena<Constant>, range: Range) {
        design();
    }

    static of(
        types: Types,
        input: owned<GroupCode>,
        constants: Arena<Constant>,
        range: Range,
        reports: mut<Reports>,
    ): Template | null {
        design();
    }

    part<Q extends Question>(question: mut<Q>, constants: Arena<Constant>, reports: mut<Reports>): Part | null {
        design();
    }
}
