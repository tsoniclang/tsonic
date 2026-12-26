import type { Type } from "./type.js";

// An optional argument has the ABI of a union or a loan and one
// transportable arm. The arm tag is the one from the shared type.
export class Transport implements ImplicitlyCopyable {
    readonly type: Type;
    readonly scalar: Type;
    readonly tag: uint32;
    mode: string;
    native: string;
    conversion: string;

    constructor(type: Type, scalar: Type, tag: uint32, native: string) {
        this.type = type;
        this.scalar = scalar;
        this.tag = tag;
        this.native = native;
        this.mode = "";
        this.conversion = "";
    }
}

export class Adapter {
    readonly id: uint32;
    readonly name: string;
    readonly result: Transport;
    readonly fails: boolean;
    access: string;
    inputs: Transport[];
    constructor(id: uint32, name: string, result: Transport, fails: boolean) {
        this.id = id;
        this.name = name;
        this.result = result;
        this.fails = fails;
        this.access = "method";
        this.inputs = [];
    }
}
