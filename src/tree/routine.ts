import type { ImplicitlyCopyable } from "@platform/core";
import type { Mark } from "./attribute.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Parameter, Type } from "./type.js";

export class Effects implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly inline: boolean;
    readonly waits: boolean;
    readonly yields: boolean;
    readonly attributes: Run<Mark> | null;

    constructor(fails: boolean, waits: boolean, yields: boolean, attributes: Run<Mark> | null, inline: boolean) {
        this.inline = inline;
        this.attributes = attributes;
        this.yields = yields;
        this.fails = !yields && (fails || waits);
        this.waits = waits;
    }
}

export class Routine implements ImplicitlyCopyable {
    readonly name: string;
    readonly inputs: Run<Parameter>;
    readonly result: Type;
    readonly body: Block;
    readonly effects: Effects;

    constructor(name: string, inputs: Run<Parameter>, result: Type, body: Block, effects: Effects) {
        this.name = name;
        this.inputs = inputs;
        this.result = result;
        this.body = body;
        this.effects = effects;
    }
}

export class Cursor implements ImplicitlyCopyable {
    readonly routine: Routine;
    readonly locals: Run<Parameter>;
    readonly element: Type;

    constructor(routine: Routine, locals: Run<Parameter>, element: Type) {
        this.routine = routine;
        this.locals = locals;
        this.element = element;
    }
}
