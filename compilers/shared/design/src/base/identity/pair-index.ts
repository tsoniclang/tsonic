import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
export class PairIndex {
    constructor() {
        design();
    }
    count(): uint32 {
        design();
    }
    leftAt(row: uint32): uint32 {
        design();
    }
    rightAt(row: uint32): uint32 {
        design();
    }
    valueAt(row: uint32): uint32 {
        design();
    }
    replaceAt(this: mut<PairIndex>, row: uint32, value: uint32): void {
        design();
    }
    lookup(left: uint32, right: uint32): uint32 | null {
        design();
    }
    pop(this: mut<PairIndex>): void {
        design();
    }
    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null {
        design();
    }
}
