/** [lld]
 * Owns: The loans of whole arms that several uses below one arm share, and the uses that go through them.
 * Excludes: Which places a loan covers. Shared has decided that every use is allowed.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable, mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { ArmPath, Deref, FieldPath, Location, SavedIndex } from "@program/targets/control/events";
import type { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

type ArmStep = FieldPath | SavedIndex | ArmPath | Deref;

/** [lld] The place of one arm. The last step selects it. Made by armPrefix, kept by HeldArms. */
export class ArmPlace {
    readonly root: BindingRef;
    readonly path: List<ArmStep>;

    constructor(root: BindingRef, path: owned<List<ArmStep>>) {
        design();
    }
}

/** [lld] Where a loan of an arm stands among the statements of its block. Made by HeldArms.next only. */
export class HeldPosition implements ImplicitlyCopyable {
    readonly statement: uint32;
    readonly serial: uint32;
    /** [lld] The number of arms in the path. */
    readonly arms: uint32;

    constructor(statement: uint32, serial: uint32, arms: uint32) {
        design();
    }
}

/** [lld] One use of a place, as frame passes it to HeldArms.reach. */
export class ArmAccess implements ImplicitlyCopyable {
    /** [lld] The number of statements before this use. */
    readonly statement: uint32;
    /** [lld] The use is a shared loan, which can live on beside a reading use of the whole union. */
    readonly shared: boolean;

    constructor(statement: uint32, shared: boolean) {
        design();
    }
}

/** [lld] The path up to the arm with this number. Null if a field that several arms share comes before it. Called by frame. */
export function armPrefix(place: Location, arm: uint32): ArmPlace | null {
    design();
}

/** [lld] The rows that select the arms of a place, the outermost first. Null where the value is not that place itself, for example
 * a converted union. Called by frame. */
export function armRows(tree: Tree, place: Location, value: Id<Expression>): IdList<Expression> | null {
    design();
}

/** [lld] The arms that one routine holds. A loan is entered with each changing loan below an arm and written only if a second use
 * goes through it. Owned by frame, which tells it about blocks, loops and the cut of a prefix. */
export class HeldArms {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    /** [lld] A block begins after this many statements. */
    open(this: mut<HeldArms>, statement: uint32): void {
        design();
    }

    /** [lld] The block that began there ends, and the loans in it are gone. A conflict inside of it is not seen by a second block at
     * the same place, such as the other branch, but by everything after them. */
    close(this: mut<HeldArms>, statement: uint32): void {
        design();
    }

    /** [lld] Forget all loans, because the statements so far become a routine of their own. */
    clear(this: mut<HeldArms>): void {
        design();
    }

    openLoop(this: mut<HeldArms>, statement: uint32): void {
        design();
    }

    closeLoop(this: mut<HeldArms>): void {
        design();
    }

    /** [lld] The statement at this position lends an arm that nothing else needs. Frame leaves it out of the block. */
    unused(statement: uint32): boolean {
        design();
    }

    /** [lld] The position for the next loan. Called directly before add. */
    next(this: mut<HeldArms>, statement: uint32, arms: uint32): HeldPosition {
        design();
    }

    /** [lld] Enter the loan of an arm that a changing loan selected. The first row belongs to that loan and reads the name as soon as
     * the arm has a second use. The other row stays the direct selection. */
    add(
        this: mut<HeldArms>,
        place: owned<ArmPlace>,
        name: Id<Binding>,
        selected: Id<Expression>,
        direct: Id<Expression>,
        at: HeldPosition,
    ): void {
        design();
    }

    /** [lld] End the loans from this number on, after a call whose result lends nothing. */
    release(this: mut<HeldArms>, from: uint32, statement: uint32): void {
        design();
    }

    /** [lld] End every held arm of a binding that is used as a whole. Called by Frame.reachWhole. */
    reachWhole(this: mut<HeldArms>, tree: mut<Tree>, root: BindingRef, statement: uint32): void {
        design();
    }

    /** [lld] Let a use go through the innermost held arm of its place, and end each held arm that it conflicts with. Gives the number
     * of arms of the place that the held one covers. */
    reach(this: mut<HeldArms>, tree: mut<Tree>, place: Location, rows: IdList<Expression> | null, at: ArmAccess): uint32 {
        design();
    }
}
