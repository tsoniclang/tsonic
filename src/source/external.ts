import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ExternalFailure, ExternalAffinity } from "../platform/vocabulary.js";
import type { NodeId } from "../base/ids.js";
import { move, type borrow, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { OperationEffects } from "./provider-effects.js";
import type { ExternalParameter, ParameterRule } from "./parameter.js";

export class ExternalSlot implements ImplicitlyCopyable {
    readonly definition: NodeId;
    readonly position: uint32;

    constructor(definition: NodeId, position: uint32) {
        this.definition = definition;
        this.position = position;
    }
}

export class ExternalRules {
    private readonly revisionValue: string;
    private readonly startValue: uint32;
    private readonly parameters: List<ParameterRule>;
    readonly effects: OperationEffects;

    constructor(revision: string, start: uint32, parameters: owned<List<ParameterRule>>, effects: OperationEffects) {
        this.revisionValue = revision;
        this.startValue = start;
        this.parameters = move(parameters);
        this.effects = effects;
    }

    revision(): string { return this.revisionValue; }
    start(): uint32 { return this.startValue; }
    parameterCount(): uint32 { return rowCount(this.parameters); }
    parameter(slot: uint32): ParameterRule { return rowAt(this.parameters, slot); }
}

class ExternalContractFields {
    readonly rules: borrow<ExternalRules>;

    constructor(rules: ExternalRules) {
        this.rules = rules;
    }
}

export class ExternalContract {
    private readonly slot: PrivateRecord<ExternalContractFields>;

    constructor(rules: ExternalRules) {
        this.slot = storeRecord("ExternalContract", new ExternalContractFields(rules));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    revision(): string { return readRecord(this, this.slot, "ExternalContract").rules.revision(); }
    start(): uint32 { return readRecord(this, this.slot, "ExternalContract").rules.start(); }
    parameterCount(): uint32 { return readRecord(this, this.slot, "ExternalContract").rules.parameterCount(); }
    parameter(slot: uint32): ExternalParameter {
        return readRecord(this, this.slot, "ExternalContract").rules.parameter(slot).parameter();
    }

    failure(): ExternalFailure {
        return readRecord(this, this.slot, "ExternalContract").rules.effects.mayFail ? "MayFail" : "Never";
    }

    affinity(): ExternalAffinity {
        return readRecord(this, this.slot, "ExternalContract").rules.effects.independent ? "Independent" : "CallingThread";
    }

    reentrant(): boolean { return readRecord(this, this.slot, "ExternalContract").rules.effects.reentrant; }
    obligation(): string | null { return readRecord(this, this.slot, "ExternalContract").rules.effects.obligation; }
    unsafe(): boolean { return readRecord(this, this.slot, "ExternalContract").rules.effects.unsafe; }
}
