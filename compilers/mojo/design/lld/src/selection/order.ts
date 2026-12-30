/** [lld]
 * Owns: One walk over a routine in the order of its source: where owners are declared, used, moved and written, its loops and its jumps.
 * Excludes: The native storage and the native forms that follow from these answers.
 */

import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { StatementRef } from "@core/bodies/structure";

/** [lld] The reachable statements and uses of a body, numbered in the order of the source. */
export class Order {
    /** [lld] The last number that was given. */
    order: uint32;
    /** [lld] By binding: the number of its declaration, or zero for an input. */
    declared: Uint32Vector;
    /** [lld] By binding: the number of the last use of the whole value. */
    whole: Uint32Vector;
    /** [lld] By binding: one if a store writes into it. */
    refilled: Uint32Vector;
    /** [lld] The owner of every field that leaves. */
    moves: Uint32Vector;
    /** [lld] Four entries for each statement that contains the move of a field: statement, owner, first number of the statement, and one if the statement itself moves it. */
    sites: Uint32Vector;
    /** [lld] Three entries for each loop: statement, first and last number. */
    loops: Uint32Vector;
    /** [lld] Three entries for each jump: number, target loop, and one for a continue. */
    jumps: Uint32Vector;
    /** [lld] Two entries for each move out of an owner or store into it: number and binding. */
    changes: Uint32Vector;
    constructor(body: SelectedBody) {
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

/** [lld] Mark the owners that are left by a jump across loops and that Mojo cannot follow behind these loops: those with a planned release, and those that the crossed loops move or write. Inputs and owners inside of the crossed loops are not marked. */
export function markJumps(body: SelectedBody, order: Order, release: Uint32Vector, marks: mut<Uint32Vector>): void {
    design();
}
