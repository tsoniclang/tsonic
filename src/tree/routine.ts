import type { Statement } from "./statement.js";
import type { Type } from "./type.js";

export class Routine {
    readonly method: uint32;
    readonly result: Type;
    inputs: uint32[];
    slots: Type[];
    statements: Statement[];

    constructor(method: uint32, result: Type) {
        this.method = method;
        this.result = result;
        this.inputs = [];
        this.slots = [];
        this.statements = [];
    }
}
