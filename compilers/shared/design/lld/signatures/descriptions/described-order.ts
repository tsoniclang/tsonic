/** [lld]
 * Owns: the order of the members of a union
 * Must not: use the number of a type or of a file
 * Compare static domains first, then exact scalar bits or the full decoded text in a stable order.
 * Distinguish char and string. Keep constructor and conditional identities independent of source
 * positions, proof order and rendering limits.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { type Kind } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export function basic(kind: Kind): boolean {
    design();
}

export function ranked(kind: Kind): boolean {
    design();
}

export class Unordered implements ImplicitlyCopyable {
    readonly left: TypeId;
    readonly right: TypeId;
    readonly argument: uint32 | null;

    constructor(left: TypeId, right: TypeId, argument: uint32 | null) {
        design();
    }
}

export class DescribedOrder {
    private readonly bindings: borrow<Bindings, bindings>;

    constructor(bindings: Bindings, site: Span) {
        design();
    }

    member(union: TypeId, position: uint32): TypeId {
        design();
    }

    count(union: TypeId): uint32 {
        design();
    }

    absent(union: TypeId): boolean {
        design();
    }

    refused(union: TypeId): Unordered | null {
        design();
    }

    prepare(this: mut<DescribedOrder>, headers: Headers, union: TypeId, reports: mut<Reports>): boolean {
        design();
    }
}
