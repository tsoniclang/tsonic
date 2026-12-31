/** [lld]
 * Owns: Ordered storage of compiler rows in every native self-build.
 * Does not: Supply a target-specific representation of the rows.
 */

import { design } from "../../design.js";

/** [lld]
 * The element type is carried in rows. A loan in Value therefore keeps
 * its origin through this list, including in the compiler's own records.
 */
export class List<Value> {
    rows: Value[];

    constructor() {
        design();
    }
}

export function createList<Value>(): List<Value> {
    design();
}

export function rowCount<Value>(list: List<Value>): uint32 {
    design();
}

export function rowAt<Value>(list: List<Value>, position: uint32): borrow<Value, list> {
    design();
}

export function editRow<Value>(list: mut<List<Value>>, position: uint32): mut<Value, list> {
    design();
}

export function appendRow<Value>(list: mut<List<Value>>, item: owned<Value>): void {
    design();
}

export function exchangeRow<Value>(list: mut<List<Value>>, position: uint32, item: owned<Value>): origins<Value, list> {
    design();
}

export function replaceRow<Value>(list: mut<List<Value>>, position: uint32, item: owned<Value>): void {
    design();
}

export function swapRows<Value>(list: mut<List<Value>>, first: uint32, second: uint32): void {
    design();
}

export function popRow<Value>(list: mut<List<Value>>): Value {
    design();
}
