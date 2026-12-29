/** [lld]
 * Owns: the operations of a list, and the release of its elements one by one
 * Excludes: releasing one element
 */

import { design } from "../../design.js";
import { type ListAction, SliceAction } from "../../core/operations/machine.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type Fault } from "../../types/domains/operators.js";
import type { Account } from "../state/account.js";
import { Growth, Shrinking } from "../state/activity.js";
import { type Instruction } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { type Location, type ObjectId, Cell } from "../state/value.js";

export function location(cell: Cell): Location {
    design();
}

export function objectAt(machine: Machine, place: Location): ObjectId {
    design();
}

export function countAt(machine: Machine, source: Source, place: Location): uint32 {
    design();
}

export class ListCall {
    constructor(source: Source, site: Instruction, target: ListAction | SliceAction) {
        design();
    }

    run(machine: mut<Machine>, source: Source, account: mut<Account>): Fault | Growth | null {
        design();
    }
}

export function shrink(machine: mut<Machine>, account: mut<Account>, shrinking: Shrinking): boolean {
    design();
}
