import type { NodeId } from "./ids.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";

export type ExternalWrite = "None" | "Contents" | "Replace";
export type ExternalCallback = "Never" | "DuringCall" | "Retained";
export type ExternalFailure = "Never" | "MayFail";
export type ExternalAffinity = "Independent" | "CallingThread";
export type ExternalCondition = "None" | "ExcludeSignedMinimum" | "Residual";

export class ExternalParameter implements ImplicitlyCopyable {
    readonly #normal: ExternalWrite;
    readonly #failure: ExternalWrite;
    readonly #retained: boolean;
    readonly #callback: ExternalCallback;
    readonly #condition: ExternalCondition;
    readonly #obligation: string | null;

    constructor(normal: ExternalWrite, failure: ExternalWrite, retained: boolean, callback: ExternalCallback,
        condition: ExternalCondition, obligation: string | null) {
        this.#normal = normal;
        this.#failure = failure;
        this.#retained = retained;
        this.#callback = callback;
        this.#condition = condition;
        this.#obligation = obligation;
    }

    static present(value: ExternalParameter): boolean {
        return typeof value === "object" && value !== null && #normal in value;
    }

    normalWrite(): ExternalWrite { return this.#normal; }
    failureWrite(): ExternalWrite { return this.#failure; }
    retained(): boolean { return this.#retained; }
    callback(): ExternalCallback { return this.#callback; }
    condition(): ExternalCondition { return this.#condition; }
    obligation(): string | null { return this.#obligation; }
}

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
    private readonly parameters: List<ExternalParameter>;
    private readonly failureValue: ExternalFailure;
    private readonly affinityValue: ExternalAffinity;
    private readonly reentrantValue: boolean;
    private readonly obligationValue: string | null;
    private readonly unsafeValue: boolean;

    constructor(revision: string, start: uint32, parameters: owned<List<ExternalParameter>>, failure: ExternalFailure,
        affinity: ExternalAffinity, reentrant: boolean, obligation: string | null, unsafe: boolean) {
        this.revisionValue = revision;
        this.startValue = start;
        this.parameters = parameters;
        this.failureValue = failure;
        this.affinityValue = affinity;
        this.reentrantValue = reentrant;
        this.obligationValue = obligation;
        this.unsafeValue = unsafe;
    }

    revision(): string { return this.revisionValue; }
    start(): uint32 { return this.startValue; }
    parameterCount(): uint32 { return rowCount(this.parameters); }
    parameter(slot: uint32): ExternalParameter { return rowAt(this.parameters, slot); }
    failure(): ExternalFailure { return this.failureValue; }
    affinity(): ExternalAffinity { return this.affinityValue; }
    reentrant(): boolean { return this.reentrantValue; }
    obligation(): string | null { return this.obligationValue; }
    unsafe(): boolean { return this.unsafeValue; }
}

export class ExternalContract {
    readonly #rules: borrow<ExternalRules>;

    constructor(rules: ExternalRules) {
        this.#rules = rules;
    }

    revision(): string { return this.#rules.revision(); }
    start(): uint32 { return this.#rules.start(); }
    parameterCount(): uint32 { return this.#rules.parameterCount(); }
    parameter(slot: uint32): ExternalParameter { return this.#rules.parameter(slot); }
    failure(): ExternalFailure { return this.#rules.failure(); }
    affinity(): ExternalAffinity { return this.#rules.affinity(); }
    reentrant(): boolean { return this.#rules.reentrant(); }
    obligation(): string | null { return this.#rules.obligation(); }
    unsafe(): boolean { return this.#rules.unsafe(); }
}
