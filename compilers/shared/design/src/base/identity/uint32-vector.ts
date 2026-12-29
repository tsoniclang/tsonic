import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
export class Uint32Vector {
    constructor(limit: uint32) {
        design();
    }
    count(): uint32 {
        design();
    }
    clear(this: mut<Uint32Vector>): void {
        design();
    }
    truncate(this: mut<Uint32Vector>, count: uint32): void {
        design();
    }
    pop(this: mut<Uint32Vector>): uint32 {
        design();
    }
    append(this: mut<Uint32Vector>, value: uint32): void {
        design();
    }
    extend(this: mut<Uint32Vector>, count: uint32): void {
        design();
    }
    last(value: uint32): uint32 {
        design();
    }
    replace(this: mut<Uint32Vector>, index: uint32, value: uint32): void {
        design();
    }
    at(index: uint32): uint32 {
        design();
    }
}
export function zeros(count: uint32): Uint32Vector {
    design();
}
