/** [lld]
 * Owns: the sets of names of record types, the order of the names, and the position of a name
 * Excludes: the types of the fields, classes
 */

import { design } from "../../design.js";
import type { OrderedPositions } from "../../base/order/order.js";
import { type borrow, type int32, type mut, type uint32 } from "../../platform/core.js";
import { RecordNames } from "../domains/steps.js";
import { type PassingMode, type TypeId } from "./type-rows.js";

export class FieldNames {
    constructor() {
        design();
    }

    append(this: mut<FieldNames>, name: string): void {
        design();
    }

    field(this: mut<FieldNames>, name: string, mode: PassingMode): void {
        design();
    }

    access(position: uint32): PassingMode {
        design();
    }
    count(): uint32 {
        design();
    }
    at(position: uint32): borrow<string, this> {
        design();
    }
    compare(left: uint32, right: uint32): int32 {
        design();
    }
}

export class RecordFields {
    names: FieldNames;

    constructor() {
        design();
    }

    append(this: mut<RecordFields>, name: string, type: TypeId): void {
        design();
    }

    part(this: mut<RecordFields>, name: string, type: TypeId, mode: PassingMode): void {
        design();
    }

    count(): uint32 {
        design();
    }
    type(position: uint32): TypeId {
        design();
    }
}

export class Records {
    constructor() {
        design();
    }

    names(this: mut<Records>, fields: FieldNames, order: OrderedPositions): RecordNames {
        design();
    }

    owner(row: uint32): borrow<RecordNames, this> {
        design();
    }

    access(names: RecordNames, position: uint32): PassingMode {
        design();
    }

    name(names: RecordNames, position: uint32): string {
        design();
    }

    position(names: RecordNames, name: string): uint32 | null {
        design();
    }
}
