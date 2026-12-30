/** [lld]
 * Owns: Whether the types in the body of an arrow fit a signature, what a body gives, and the answers that can be used
 *   again
 * Excludes: Permissions, captures, choosing the candidate
 * Commit only the selected scope and dependencies. The canonical type arena can retain interned terms
 * without retaining their failed assumptions or use sites.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import type { ParameterList, PassingMode, TypeId, TypeRange } from "../../types/rows/type-rows.js";
import { Unresolved } from "../rows/returned.js";

function token(access: PassingMode): uint32 {
    design();
}

export class BodyType implements ImplicitlyCopyable {
    readonly type: TypeId | null;

    readonly claims: boolean;

    constructor(type: TypeId | null, claims: boolean) {
        design();
    }
}

export class BodyFit implements ImplicitlyCopyable {
    readonly fits: boolean;
    readonly claims: boolean;

    constructor(fits: boolean, claims: boolean) {
        design();
    }
}

export class ScalarTrial implements ImplicitlyCopyable {
    readonly supplied: NodeId | null;
    readonly parameters: TypeRange;
    readonly members: TypeRange;

    constructor(supplied: NodeId | null, parameters: TypeRange, members: TypeRange) {
        design();
    }

    member(types: Types, type: TypeId): TypeId {
        design();
    }
}

export class Trials {
    needsClaim: boolean;
    withheld: boolean;
    ranking: boolean;
    scalar: ScalarTrial | null;

    constructor() {
        design();
    }

    need(this: mut<Trials>, site: NodeId, declaration: DeclarationId, reports: mut<Reports>): void {
        design();
    }

    unresolved(this: mut<Trials>, reports: mut<Reports>): Unresolved | null {
        design();
    }

    step(this: mut<Trials>, from: uint32, token: uint32): uint32 {
        design();
    }

    text(this: mut<Trials>, value: string): uint32 {
        design();
    }

    opened(this: mut<Trials>, path: uint32, inputs: ParameterList, count: uint32, access: PassingMode): uint32 {
        design();
    }

    given(path: uint32): BodyType | null {
        design();
    }

    give(this: mut<Trials>, path: uint32, body: BodyType): void {
        design();
    }

    answer(path: uint32, type: TypeId): BodyFit | null {
        design();
    }

    record(this: mut<Trials>, path: uint32, type: TypeId, answer: BodyFit): void {
        design();
    }
}

export function contradicted(first: uint32, reports: Reports): boolean {
    design();
}
