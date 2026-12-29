/** [lld]
 * Owns: objects, their cells, filled arrays, objects that grow
 * Excludes: meaning of a type
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { CarrierKind } from "../../types/rows/carrier.js";
import { type Cell, type ObjectId } from "./value.js";

export class Allocation implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly kind: CarrierKind;
    readonly retired: boolean;

    constructor(type: TypeId, kind: CarrierKind, retired: boolean) {
        design();
    }
}

export class Memory {
    constructor() {
        design();
    }

    make(this: mut<Memory>, count: uint32): ObjectId {
        design();
    }

    allocate(this: mut<Memory>, count: uint32, allocation: Allocation | null): ObjectId {
        design();
    }

    allocation(object: ObjectId): Allocation | null {
        design();
    }

    retire(this: mut<Memory>, object: ObjectId): void {
        design();
    }

    open(this: mut<Memory>, count: uint32): ObjectId {
        design();
    }

    detach(this: mut<Memory>, object: ObjectId, left: uint32): ObjectId {
        design();
    }

    gap(object: ObjectId, position: uint32): boolean {
        design();
    }

    push(this: mut<Memory>, object: ObjectId, value: Cell): void {
        design();
    }

    insert(this: mut<Memory>, object: ObjectId, position: uint32, value: Cell): void {
        design();
    }

    remove(this: mut<Memory>, object: ObjectId, position: uint32): Cell {
        design();
    }

    fill(this: mut<Memory>, length: uint32, zero: Cell): ObjectId {
        design();
    }

    count(object: ObjectId): uint32 {
        design();
    }

    zero(object: ObjectId): Cell | null {
        design();
    }

    has(object: ObjectId, position: uint32): boolean {
        design();
    }

    read(object: ObjectId, position: uint32): Cell {
        design();
    }

    write(this: mut<Memory>, object: ObjectId, position: uint32, value: Cell): void {
        design();
    }

    positions(object: ObjectId): Uint32Vector {
        design();
    }
}
