import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Mark } from "./attribute.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Parameter, Type } from "./type.js";

export class Convention implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly yields: boolean;
    readonly contract: boolean;
    readonly callsSelf: boolean;
    readonly acknowledged: boolean;

    constructor(waits: boolean, yields: boolean, contract: boolean, callsSelf: boolean, acknowledged: boolean) {
        this.acknowledged = acknowledged;
        this.callsSelf = callsSelf;
        this.waits = waits;
        this.yields = yields;
        this.contract = contract;
    }
}

export const requestsOnly: uint32 = 0;
export const walkOnly: uint32 = 1;
export const bothEntries: uint32 = 2;

export class Effects implements ImplicitlyCopyable {
    readonly contract: boolean;
    readonly callsSelf: boolean;
    readonly acknowledged: boolean;
    readonly fails: boolean;
    readonly inline: boolean;
    readonly entries: uint32;
    readonly waits: boolean;
    readonly yields: boolean;
    readonly attributes: Run<Mark> | null;

    constructor(fails: boolean, convention: Convention, attributes: Run<Mark> | null, inline: boolean, entries: uint32) {
        this.entries = entries;
        this.callsSelf = convention.callsSelf;
        this.acknowledged = convention.acknowledged;
        this.contract = convention.contract;
        const waits = convention.waits;
        const yields = convention.yields;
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
