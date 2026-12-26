import type { ImplicitlyCopyable } from "@platform/core";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Parameter, Type } from "./type.js";

export class Routine implements ImplicitlyCopyable {
    readonly name: string;
    readonly inputs: Run<Parameter>;
    readonly result: Type;
    readonly body: Block;

    constructor(name: string, inputs: Run<Parameter>, result: Type, body: Block) {
        this.name = name;
        this.inputs = inputs;
        this.result = result;
        this.body = body;
    }
}
