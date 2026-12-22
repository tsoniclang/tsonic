import { attach, attachRecord, attached, inspect, present, protect, readRecord, storeRecord, type PrivateRecord,
    type PrivateValue } from "../platform/private.js";
import type { ExternalWrite, ExternalCallback, ExternalFailure, ExternalAffinity, ExternalCondition } from "../platform/vocabulary.js";
export type { ExternalWrite, ExternalCallback, ExternalFailure, ExternalAffinity, ExternalCondition } from "../platform/vocabulary.js";
import type { NodeId } from "./ids.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";

class ExternalParameterFields implements ImplicitlyCopyable {
    readonly normal: ExternalWrite;
    readonly failure: ExternalWrite;
    readonly retained: boolean;
    readonly callback: ExternalCallback;
    readonly condition: ExternalCondition;
    readonly obligation: string | null;

    constructor(normal: ExternalWrite, failure: ExternalWrite, retained: boolean, callback: ExternalCallback,
        condition: ExternalCondition, obligation: string | null) {
        this.normal = normal;
        this.failure = failure;
        this.retained = retained;
        this.callback = callback;
        this.condition = condition;
        this.obligation = obligation;
    }
}

export class ExternalParameter implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ExternalParameterFields>;

    constructor(normal: ExternalWrite, failure: ExternalWrite, retained: boolean, callback: ExternalCallback,
        condition: ExternalCondition, obligation: string | null) {
        this.slot = protect("ExternalParameter", new ExternalParameterFields(normal, failure, retained,
            callback, condition, obligation));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static present(value: ExternalParameter): boolean {
        return present(value, "ExternalParameter") && attached(value, value.slot);
    }

    normalWrite(): ExternalWrite { return inspect(this, this.slot, "ExternalParameter").normal; }
    failureWrite(): ExternalWrite { return inspect(this, this.slot, "ExternalParameter").failure; }
    retained(): boolean { return inspect(this, this.slot, "ExternalParameter").retained; }
    callback(): ExternalCallback { return inspect(this, this.slot, "ExternalParameter").callback; }
    condition(): ExternalCondition { return inspect(this, this.slot, "ExternalParameter").condition; }
    obligation(): string | null { return inspect(this, this.slot, "ExternalParameter").obligation; }
}

export class ExternalSlot implements ImplicitlyCopyable {
    readonly definition: NodeId;
    readonly position: uint32;

    constructor(definition: NodeId, position: uint32) {
        this.definition = definition;
        this.position = position;
    }
}

class Write implements ImplicitlyCopyable {
    private readonly level: uint32;

    constructor(level: uint32) {
        if (level > 2) throw new Error("Unknown mutation");
        this.level = level;
    }

    name(): ExternalWrite { return !this.changes() ? "None" : this.whole() ? "Replace" : "Contents"; }
    changes(): boolean { return this.level !== 0; }
    whole(): boolean { return this.level === 2; }
    exceeds(other: Write): boolean { return this.level > other.level; }
}

export const read = new Write(0);
export const payload = new Write(1);
export const whole = new Write(2);

export type { Write };

class Callback implements ImplicitlyCopyable {
    private readonly mode: uint32;

    constructor(mode: uint32) {
        if (mode > 2) throw new Error("Invalid callback mode");
        this.mode = mode;
    }

    invokes(): boolean { return this.mode !== 0; }
    retains(): boolean { return this.mode === 2; }
    name(): ExternalCallback { return !this.invokes() ? "Never" : this.retains() ? "Retained" : "DuringCall"; }
}

export const noCallback = new Callback(0);
export const duringCall = new Callback(1);
export const retainedCall = new Callback(2);

export class ParameterRule implements ImplicitlyCopyable {
    readonly normal: Write;
    readonly failure: Write;
    readonly retained: boolean;
    readonly callback: Callback;
    readonly excludesMinimum: boolean;
    readonly obligation: string | null;

    constructor(normal: Write, failure: Write, retained: boolean, callback: Callback,
        excludesMinimum: boolean, obligation: string | null) {
        if (excludesMinimum && obligation !== null) throw new Error("Conflicting parameter conditions");
        this.normal = normal;
        this.failure = failure;
        this.retained = retained;
        this.callback = callback;
        this.excludesMinimum = excludesMinimum;
        this.obligation = obligation;
    }

    unsafe(): boolean { return this.excludesMinimum || this.obligation !== null; }

    parameter(): ExternalParameter {
        return new ExternalParameter(this.normal.name(), this.failure.name(), this.retained, this.callback.name(),
            this.excludesMinimum ? "ExcludeSignedMinimum" : this.obligation === null ? "None" : "Residual", this.obligation);
    }
}

export class ExternalRules {
    private readonly revisionValue: string;
    private readonly startValue: uint32;
    private readonly parameters: List<ParameterRule>;
    readonly mayFail: boolean;
    readonly independent: boolean;
    private readonly reentrantValue: boolean;
    private readonly obligationValue: string | null;
    private readonly unsafeValue: boolean;

    constructor(revision: string, start: uint32, parameters: owned<List<ParameterRule>>, mayFail: boolean,
        independent: boolean, reentrant: boolean, obligation: string | null, unsafe: boolean) {
        this.revisionValue = revision;
        this.startValue = start;
        this.parameters = move(parameters);
        this.mayFail = mayFail;
        this.independent = independent;
        this.reentrantValue = reentrant;
        this.obligationValue = obligation;
        this.unsafeValue = unsafe;
    }

    revision(): string { return this.revisionValue; }
    start(): uint32 { return this.startValue; }
    parameterCount(): uint32 { return rowCount(this.parameters); }
    parameter(slot: uint32): ParameterRule { return rowAt(this.parameters, slot); }
    reentrant(): boolean { return this.reentrantValue; }
    obligation(): string | null { return this.obligationValue; }
    unsafe(): boolean { return this.unsafeValue; }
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
        return readRecord(this, this.slot, "ExternalContract").rules.mayFail ? "MayFail" : "Never";
    }

    affinity(): ExternalAffinity {
        return readRecord(this, this.slot, "ExternalContract").rules.independent ? "Independent" : "CallingThread";
    }

    reentrant(): boolean { return readRecord(this, this.slot, "ExternalContract").rules.reentrant(); }
    obligation(): string | null { return readRecord(this, this.slot, "ExternalContract").rules.obligation(); }
    unsafe(): boolean { return readRecord(this, this.slot, "ExternalContract").rules.unsafe(); }
}
