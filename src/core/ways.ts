import { Uint32Vector } from "../base/uint32-vector.js";
import type { mut, uint32 } from "../platform/core.js";
import type { OperationId } from "./operation.js";

const nothing: uint32 = 0;
const failing: uint32 = 1;
const completing: uint32 = 2;

// How control can leave the operations of a template. A way is missing only if no type can take it.
export class Ways {
    private rows: Uint32Vector;
    // For a `Scope`, one more than the first operation at which leaving it can end with an error. Zero if there is none.
    private exits: Uint32Vector;

    constructor() {
        this.rows = new Uint32Vector(0xffff_ffff);
        this.exits = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.rows.count(); }

    // The next operation. An error can come from the operation or from what it releases.
    add(this: mut<Ways>, fails: boolean, completes: boolean, exit: uint32): void {
        this.rows.append((fails ? failing : nothing) + (completes ? completing : nothing));
        this.exits.append(exit);
    }

    fails(id: OperationId): boolean { return (this.rows.at(id.position) & failing) !== 0; }
    completes(id: OperationId): boolean { return (this.rows.at(id.position) & completing) !== 0; }
    exit(id: OperationId): uint32 { return this.exits.at(id.position); }
}
