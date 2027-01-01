/** [lld]
 * After recording calls, leave only stored captures without an invocation marked as storage-only.
 * Record whether a capture is a stored enum case or a direct receiver. Only the former requires a call through the callable type.
 * Owns: Rust environment declarations, lifetimes and adapter names.
 * Excludes: Propagating retained suppliers or transfers through the call graph.
 */

import type { Uint32Vector } from "@base/identity/uint32-vector";
import { design } from "../../design.js";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import type { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Graph } from "@base/order/graph";
import { type mut, type uint32 } from "@platform/core";

/** [lld] Generate a private type name for the closed capture record. */
export function environmentName(id: ClosureId): string {
    design();
}

/** [lld] Choose a plain Rust item when the selected callable representation permits it. */
export function functionStorage(program: Program, selected: Selection, type: TypeId): boolean {
    design();
}

/** [lld] Intern native variants and views by selected type and supplier identity. */
export class Environments {
    /** [lld] Rust enum variants by selected alternative. */
    variants: PairIndex;
    /** [lld] Written closure suppliers that implement a native one-shot input directly. */
    transfers: PairIndex;
    /** [lld] Native borrowed views of the selected environments. */
    views: PairIndex;

    /** [lld] Add every callable supplier-to-view edge and stored capture edge to the storage graph after excluding independent fields. Spread borrowed representations to a fixed point before assigning lifetimes to the individual capturing structs. Include direct environments only for their own fields. */
    constructor(program: Program, selected: Selection, loans: Uint32Vector, storage: mut<Graph>) {
        design();
    }

    /** [lld] Record an arrow whose job a thread of its own invokes. The checked program gives such a job its own launch where it needs an executor. */
    retainIndependent(this: mut<Environments>, type: TypeId): void {
        design();
    }

    /** [lld] A stored capture without an invocation still owns its fields until its end. */
    storageOnly(type: TypeId, id: ClosureId): boolean {
        design();
    }

    /** [lld] Report whether this arrow also admits independent calls. */
    mixed(type: TypeId): boolean {
        design();
    }

    /** [lld] Whether an arrow of mixed demand holds a body that needs a caller neither at its call nor at its end. */
    independent(type: TypeId, invocation: uint32): boolean {
        design();
    }

    /** [lld] Record the presence of an exposed capture loan. */
    scope(this: mut<Environments>, body: uint32, capture: boolean): void {
        design();
    }
    /** [lld] Use the selected Rust lifetime for a capture or parameter. */
    lifetime(body: uint32, capture: boolean): boolean {
        design();
    }

    /** [lld] Reserve the scoped worker token type. */
    token(this: mut<Environments>, type: TypeId): void {
        design();
    }
    /** [lld] Check the supplied token type against scoped worker groups. Test a stored scoped job with borrowed captures separately from an independent Send job. */
    group(type: TypeId): boolean {
        design();
    }

    /** [lld] This closure itself changes what it holds. Another closure of its type can do so while this one only reads.
     * Read by routine for its receiver, by types/arrow for its case and by expressions/calls for a direct call. */
    mutates(closure: Id<ClosureKey>): boolean {
        design();
    }
    /** [lld] Read the mutable capture requirement of this arrow. */
    changes(type: TypeId): boolean {
        design();
    }
    /** [lld] Read the borrowed capture requirement of this arrow. */
    borrows(type: TypeId): boolean {
        design();
    }
}
