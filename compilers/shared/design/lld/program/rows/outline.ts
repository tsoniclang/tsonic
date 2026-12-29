/** [lld]
 * Owns: `Outline`: the blocks of a body as a tree. Index starts with flag changes for the control queries of part 24
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { RouteId, StartId } from "../../core/bodies/release.js";
import type { Body } from "../../core/bodies/body.js";
import { type ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

export class Spot implements ImplicitlyCopyable {
    readonly block: uint32;
    readonly position: uint32;

    constructor(block: uint32, position: uint32) {
        design();
    }
}

export class Outline {
    constructor(body: Body) {
        design();
    }

    count(): uint32 {
        design();
    }
    size(block: uint32): uint32 {
        design();
    }
    spot(operation: OperationId): Spot {
        design();
    }

    operation(body: Body, spot: Spot): OperationId {
        design();
    }

    inside(operation: OperationId): uint32 {
        design();
    }

    owner(block: uint32): uint32 {
        design();
    }
    scope(scope: ScopeId): uint32 {
        design();
    }

    last(block: uint32): boolean {
        design();
    }

    scopeOf(block: uint32): ScopeId | null {
        design();
    }

    inBlock(operation: OperationId, block: uint32): uint32 {
        design();
    }

    contains(outer: OperationId, operation: OperationId): boolean {
        design();
    }

    within(block: uint32, operation: OperationId): boolean {
        design();
    }
}

export class StartChanges {
    constructor(code: Verified) {
        design();
    }

    at(start: StartId): boolean {
        design();
    }

    quiet(code: Verified, start: StartId, route: RouteId): boolean {
        design();
    }

    sameContext(code: Verified, start: StartId, route: RouteId): boolean {
        design();
    }
}
