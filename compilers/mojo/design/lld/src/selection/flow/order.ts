/** [lld] Keep the selected expression of a moved path, including every intermediate field. Distinguish a store of the whole variable from a store into one of its fields. */
/** [lld] Record one field move for each selected path of owned fields, followed at most by a selected alternative. Request a consuming unpack for each intermediate field type. Record writes to fields separately from whole replacements so a refilled sibling does not suppress a permanent transfer. */
/** [lld]
 * Owns: One walk over a routine in the order of its source: where owners are declared, used, moved and written, its loops and its jumps.
 * Excludes: The native storage and the native forms that follow from these answers.
 * Count a move from a field through its selected arm as a move from the field. Selection consumes the union container on that path.
 */

import type { zeros } from "@base/identity/uint32-vector";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { List } from "@platform/list";
import type { BindingRef, ExpressionRef, StatementRef } from "@core/bodies/structure";

/** [lld] The reachable statements and uses of a body, numbered in the order of the source. */
export class Order {
    /** [lld] The last number that was given. */
    order: uint32;
    /** [lld] By binding: the number of its declaration, or zero for an input. */
    declared: Uint32Vector;
    /** [lld] By binding: the number of the last use of the whole value. */
    whole: Uint32Vector;
    /** [lld] By binding: the number of the last store into it, or zero. */
    refilled: Uint32Vector;
    /** [lld] A write through the binding or through a subsequent owner requires writable access. Whole replacements and field initialization alone do not. */
    writesThrough: Uint32Vector;
    /** [lld] Reachable initializers, replacements, decompositions and returns that hand on ownership. */
    handoffs: List<StatementRef>;
    /** [lld] Reachable calls that can pass ownership to a selected parameter. */
    calls: List<ExpressionRef>;
    /** [lld] The owner of every field that leaves. */
    moves: Uint32Vector;
    /** [lld] The places whose value goes to a new owner, each with 1 for a move, 2 for a copy of a whole variable and 3 for any other copy. */
    given: Uint32Vector;
    /** [lld] The operands whose text depends on the native type: of a conversion, of arithmetic, in a text or a capture. */
    formed: Uint32Vector;

    /** [lld] The operands of an equality: a text and a number have one under every parameter. */
    compared: Uint32Vector;

    /** [lld] First field of each move, at the same position as its root in moves. */
    movedFields: Uint32Vector;
    paths: List<ExpressionRef>;
    /** [lld] Binding, field position or the whole binding sentinel, and order of each store. */
    writes: Uint32Vector;
    // Types made from fields, opened by a whole transfer, or supplied as a zero on device.
    assemblies: Uint32Vector;
    transfers: Uint32Vector;
    zeros: Uint32Vector;
    /** [lld] Six entries per field move site. Store the statement, binding, first order, whether the statement itself moves the field before another whole use, the first field position and the expression of the move. */
    sites: Uint32Vector;
    /** [lld] Three entries for each loop: statement, first and last number. */
    loops: Uint32Vector;
    /** [lld] Three entries for each jump: number, target loop, and one for a continue. */
    jumps: Uint32Vector;
    /** [lld] Two entries for each move out of an owner or store into it: number and binding. */
    changes: Uint32Vector;
    /** [lld] By binding: one if an operand is saved in it. */
    saved: Uint32Vector;
    /** [lld] Reachable borrowed returns and constructor stores for projecting result origins. Owned returns are in handoffs. Preserve the original references and visit nested branches and loops in the same walk. */
    retained: List<StatementRef>;
    /** [lld] The reachable finalizers. */
    finalizers: List<StatementRef>;
    /** [lld] The number of waits so far. */
    waits: uint32;
    /** [lld] Two entries for each expression or switch with a wait in a branch: position, and one for an expression. */
    paused: Uint32Vector;
    constructor(body: SelectedBody) {
        design();
    }
    /** [lld] Whether a branch of this expression or of this switch waits: the right side of a short circuit, an arm of a conditional or a fallback, and a key or a guard behind the first key. */
    pauses(id: ExpressionRef | StatementRef): boolean {
        design();
    }
    /** [lld] Call behind the branches of a choice, with the number of waits in front of them. */
    branched(this: mut<Order>, position: uint32, side: uint32, before: uint32): void {
        design();
    }
    /** [lld] The next number. */
    next(this: mut<Order>): uint32 {
        design();
    }
    /** [lld] Number the declaration of a binding. Nothing without one. */
    declare(this: mut<Order>, id: BindingRef | null): void {
        design();
    }
    /** [lld] Number a use of the whole value. */
    read(this: mut<Order>, id: BindingRef): void {
        design();
    }
    /** [lld] Number a move out of an owner or a store into it. */
    change(this: mut<Order>, id: BindingRef): void {
        design();
    }
    /** [lld] Note a jump with its own number. `again` is one for a continue. */
    jump(this: mut<Order>, now: uint32, loop: StatementRef, again: uint32): void {
        design();
    }
    /** [lld] Note a loop when its last part is walked. `from` is its first number. */
    loop(this: mut<Order>, id: StatementRef, from: uint32): void {
        design();
    }
    /** [lld] Call after each child of a sequence, with the number before it. Keep the child if the first whole use of the object of a constructor lies in it. The outermost child comes last. */
    passed(this: mut<Order>, id: StatementRef, from: uint32): void {
        design();
    }
    /** [lld] The outermost statement with the first whole use of the object of a constructor, if no statement from there on writes a field. The object is whole before it. */
    whenWhole(): StatementRef | null {
        design();
    }
    /** [lld] Whether a reachable continue of the source goes to this loop. */
    continued(loop: StatementRef): boolean {
        design();
    }
}

/** [lld] Walk the body once. */
export function orderOf(body: SelectedBody): Order {
    design();
}

/** [lld] Whether the binding is stored, changed or moved between two places of the order. */
export function changedIn(order: Order, binding: uint32, from: uint32, to: uint32): boolean {
    design();
}

/** [lld] Mark the owners that are left by a jump across loops and that Mojo cannot follow behind these loops: those with a planned release, and those that the crossed loops move or write. Inputs and owners inside of the crossed loops are not marked. */
export function markJumps(body: SelectedBody, order: Order, release: Uint32Vector, marks: mut<Uint32Vector>): void {
    design();
}
