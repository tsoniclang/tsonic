import type { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, move, type uint32 } from "../../platform/core.js";

// For each row the calls of it, as a chain. Zero ends a chain, so a call is stored as its position plus one.
export class Callers<Row> {
    private first: Uint32Vector;
    private next: Uint32Vector;

    // `callees` has the called row of each call.
    constructor(rows: uint32, callees: IdList<Row>) {
        let first = new Uint32Vector(rows);
        let next = new Uint32Vector(callees.count());
        for (let position: uint32 = 0; position < rows; position += 1) {
            first.append(0);
        }
        for (let call: uint32 = 0; call < callees.count(); call += 1) {
            const callee = callees.at(call).position;
            if (callee >= rows) {
                throw new Error("Effect dependency on an undeclared body");
            }
            next.append(first.at(callee));
            first.replace(callee, call + 1);
        }
        this.first = move(first);
        this.next = move(next);
    }

    of(row: Id<Row>): uint32 {
        return this.first.at(row.position);
    }
    after(link: uint32): uint32 {
        return this.next.at(link - 1);
    }
}
