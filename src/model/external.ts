import type { uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";

export type ExternalWrite = "None" | "Contents" | "Replace";
export type ExternalCallback = "Never" | "DuringCall" | "Retained";
export type ExternalFailure = "Never" | "MayFail";
export type ExternalAffinity = "Independent" | "CallingThread";
export type ExternalCondition = "None" | "ExcludeSignedMinimum" | "Residual";

export class ExternalParameter {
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

export class ExternalContract {
    readonly #revision: string;
    readonly #start: uint32;
    readonly #parameters: List<ExternalParameter>;
    readonly #failure: ExternalFailure;
    readonly #affinity: ExternalAffinity;
    readonly #reentrant: boolean;
    readonly #obligation: string | null;
    readonly #unsafe: boolean;

    constructor(revision: string, start: uint32, parameters: List<ExternalParameter>, failure: ExternalFailure,
        affinity: ExternalAffinity, reentrant: boolean, obligation: string | null, unsafe: boolean) {
        this.#revision = revision;
        this.#start = start;
        this.#parameters = parameters;
        this.#failure = failure;
        this.#affinity = affinity;
        this.#reentrant = reentrant;
        this.#obligation = obligation;
        this.#unsafe = unsafe;
    }

    revision(): string { return this.#revision; }
    start(): uint32 { return this.#start; }
    parameterCount(): uint32 { return rowCount(this.#parameters); }
    parameter(slot: uint32): ExternalParameter { return rowAt(this.#parameters, slot); }
    failure(): ExternalFailure { return this.#failure; }
    affinity(): ExternalAffinity { return this.#affinity; }
    reentrant(): boolean { return this.#reentrant; }
    obligation(): string | null { return this.#obligation; }
    unsafe(): boolean { return this.#unsafe; }
}
