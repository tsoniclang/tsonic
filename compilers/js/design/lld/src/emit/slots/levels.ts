import { design } from "../../../design.js";
import type { Verified } from "@core/bodies/verified";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { Projection } from "@program/targets/control/releases";

export class Spot implements ImplicitlyCopyable {
    readonly block: uint32;
    readonly position: uint32;

    constructor(block: uint32, position: uint32) {
        design();
    }
}

export class Levels {
    constructor(outline: Outline, projection: Projection, code: Verified) {
        design();
    }

    guardedAt(id: OperationId): boolean {
        design();
    }

    operation(id: OperationId): Spot {
        design();
    }

    at(spot: Spot): OperationId {
        design();
    }

    begins(spot: Spot): ScopeId | null {
        design();
    }

    around(spot: Spot): Spot {
        design();
    }

    opens(outer: uint32, inner: uint32): boolean {
        design();
    }

    outside(scope: ScopeId, spot: Spot): Spot {
        design();
    }

    join(left: Spot, right: Spot): Spot {
        design();
    }
}
