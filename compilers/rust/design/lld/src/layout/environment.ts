/** [lld]
 * Owns: Rust environment declarations, lifetimes and adapter names.
 * Excludes: Propagating retained suppliers or transfers through the call graph.
 */

import { design } from "../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import type { ClosureId } from "@core/storage/key";

import type { Selection } from "@program/targets/control/select";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";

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
    /** [lld] Record the demanded native arrow representations by supplier type. */
    suppliers: PairIndex;
    /** [lld] Native borrowed views of the selected environments. */
    views: PairIndex;

    constructor(program: Program, selected: Selection) {
        design();
    }

    /** [lld] Keep the selected callable independent when the native adapter retains its invocation. */
    retainIndependent(this: mut<Environments>, type: TypeId, invocation: uint32): void {
        design();
    }

    /** [lld] Report whether this arrow also admits independent calls. */
    mixed(type: TypeId): boolean {
        design();
    }

    /** [lld] Read the calling convention of this selected alternative. */
    independent(type: TypeId, invocation: uint32): boolean {
        design();
    }

    /** [lld] Register the checked worker adapter and its exclusive calling convention. */
    worker(this: mut<Environments>, body: uint32, exclusive: boolean): void {
        design();
    }

    /** [lld] Read whether this supplier uses the native worker adapter. */
    bounded(body: uint32): boolean {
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
    /** [lld] Check the supplied token type against scoped worker groups. */
    group(type: TypeId): boolean {
        design();
    }

    /** [lld] Select the native end of a transferred environment. */
    nativeEnd(body: uint32): boolean {
        design();
    }
    /** [lld] Use a stored variant for an environment without a native adapter. */
    stored(body: uint32): boolean {
        design();
    }
    /** [lld] Use the local form only for an admitted direct environment. */
    local(body: uint32): boolean {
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
