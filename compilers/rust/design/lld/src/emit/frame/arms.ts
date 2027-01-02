/** [lld]
 * The same symbolic index designates the same projection. Distinct symbolic
 * identities can coincide on application and cannot prove disjointness.
 * Owns: The match that gives several parts of one arm a loan each, and the uses that go through it.
 * Allocate held and tested payload loans through the common reference binding owner.
 * Excludes: Which places a loan covers. Shared has decided that every use is allowed.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable, mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { ArmPath, Deref, FieldPath, Location, SavedIndex } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import type { HeldMatch } from "../../tree/statement.js";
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

/** [lld] One use of a place, as frame passes it to HeldArms.reach and HeldArms.enter. */
export class ArmAccess implements ImplicitlyCopyable {
    /** [lld] The number of statements before this use. */
    readonly statement: uint32;
    /** [lld] The row of the used place. Null if the use is a move. */
    readonly value: Id<Expression> | null;
    /** [lld] The use changes its place, by a loan or by a store. */
    readonly changes: boolean;

    constructor(statement: uint32, value: Id<Expression> | null, changes: boolean) {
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

/** [lld] Whether this row selects an arm in order to change it. Called by frame. */
export function writesArm(tree: Tree, id: Id<Expression>): boolean {
    design();
}

/** [lld] The arms that one routine holds. Each changing loan below an arm begins a match, which is written only if a second use needs
 * it. The uses are collected until the block of the match closes. Then the parts are known, and the row of each use becomes a read
 * of its part. Owned by frame, which tells it about blocks, loops and the cut of a prefix. */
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

    /** [lld] Begin the match of one arm at this statement. The row is empty until settle writes it. Called by frame, which enters the
     * changing loan directly afterwards. */
    add(this: mut<HeldArms>, tree: mut<Tree>, place: owned<ArmPlace>, statement: uint32): Id<HeldMatch> {
        design();
    }

    /** [lld] End the loans from this number on, after a call whose result lends nothing. */
    release(this: mut<HeldArms>, from: uint32, statement: uint32): void {
        design();
    }

    /** [lld] End every held arm of a binding that is used as a whole. Called by Frame.reachWhole. */
    reachWhole(this: mut<HeldArms>, root: BindingRef, statement: uint32): void {
        design();
    }

    /** [lld] Let a use go through the innermost held arm of its place, and end each held arm that it conflicts with. Gives the number
     * of arms of the place that the held one covers. */
    reach(this: mut<HeldArms>, tree: Tree, place: Location, rows: IdList<Expression> | null, at: ArmAccess): uint32 {
        design();
    }

    /** [lld] Enter one use of the held arm with this number. The arm row is the one that selects the arm in the row of the use. */
    enter(this: mut<HeldArms>, tree: Tree, index: uint32, place: Location, arm: Id<Expression>, at: ArmAccess): void {
        design();
    }

    /** [lld] Write the matches that began at or after this statement: choose their parts and point each use to its part. Called by
     * frame before it forms the block. */
    settle(this: mut<HeldArms>, tree: mut<Tree>, statement: uint32): void {
        design();
    }
}
