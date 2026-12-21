import { InputIssue, type Problems } from "../model/admission.js";
import { ExternalRules, ExternalParameter, type ExternalAffinity, type ExternalFailure, type ExternalWrite } from "../model/external.js";
import { ModuleKey, validFlag } from "../model/project.js";
import { isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { type InputList, inputAt, inputCount, validInputs } from "../platform/input.js";
import { appendRow, createList, rowAt, type List } from "../platform/list.js";
import { type SourceText, validLabel } from "../platform/text.js";

export class ExternalOperation {
    readonly #start: uint32;
    readonly #parameters: InputList<ExternalParameter>;
    readonly #failure: ExternalFailure;
    readonly #affinity: ExternalAffinity;
    readonly #reentrant: boolean;
    readonly #obligation: string | null;

    constructor(start: uint32, parameters: owned<InputList<ExternalParameter>>, failure: ExternalFailure,
        affinity: ExternalAffinity, reentrant: boolean, obligation: string | null) {
        this.#start = start;
        this.#parameters = parameters;
        this.#failure = failure;
        this.#affinity = affinity;
        this.#reentrant = reentrant;
        this.#obligation = obligation;
    }

    static present(value: ExternalOperation): boolean {
        return typeof value === "object" && value !== null && #start in value;
    }

    start(): uint32 { return this.#start; }
    parameters(): borrow<InputList<ExternalParameter>> { return this.#parameters; }
    failure(): ExternalFailure { return this.#failure; }
    affinity(): ExternalAffinity { return this.#affinity; }
    reentrant(): boolean { return this.#reentrant; }
    obligation(): string | null { return this.#obligation; }
}

export class ExternalModule {
    readonly #key: ModuleKey;
    readonly #revision: string;
    readonly #text: string;
    readonly #operations: InputList<ExternalOperation>;

    constructor(key: ModuleKey, revision: string, text: string, operations: owned<InputList<ExternalOperation>>) {
        this.#key = key;
        this.#revision = revision;
        this.#text = text;
        this.#operations = operations;
    }

    static present(value: ExternalModule): boolean {
        return typeof value === "object" && value !== null && #key in value;
    }

    key(): ModuleKey { return this.#key; }
    revision(): string { return this.#revision; }
    text(): string { return this.#text; }
    operations(): borrow<InputList<ExternalOperation>> { return this.#operations; }
}

function write(value: ExternalWrite): boolean {
    return value === "None" || value === "Contents" || value === "Replace";
}

function readParameter(input: ExternalParameter): ExternalParameter | null {
    if (!ExternalParameter.present(input)) return null;
    const normal = input.normalWrite();
    const failure = input.failureWrite();
    const retained = input.retained();
    const callback = input.callback();
    const condition = input.condition();
    const obligation = input.obligation();
    if (!write(normal) || !write(failure) || !validFlag(retained)
        || (callback !== "Never" && callback !== "DuringCall" && callback !== "Retained")
        || (condition !== "None" && condition !== "Residual" && condition !== "ExcludeSignedMinimum")
        || (condition === "Residual" ? obligation === null || !validLabel(obligation) : obligation !== null)) return null;
    return new ExternalParameter(normal, failure, retained, callback, condition, obligation);
}

export function admitContracts(module: ExternalModule, key: ModuleKey, source: SourceText,
    problems: mut<Problems>): List<ExternalRules> | null {
    if (!ExternalModule.present(module)) return problems.invalid(InputIssue.external(key));
    const identity = module.key();
    const revision = module.revision();
    const operations = module.operations();
    if (!ModuleKey.valid(identity) || key.compare(identity) !== 0 || !validLabel(revision)
        || source.content() !== module.text() || !validInputs(operations)) return problems.invalid(InputIssue.external(key));
    const count = inputCount(operations);
    if (!problems.admitRows(count)) return null;
    let contracts = createList<ExternalRules>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = inputAt(operations, position);
        if (item === null || !ExternalOperation.present(item)) return problems.invalid(InputIssue.external(key));
        const start = item.start();
        const parameters = item.parameters();
        const failure = item.failure();
        const affinity = item.affinity();
        const reentrant = item.reentrant();
        const obligation = item.obligation();
        if (!isUint32(start) || start >= source.length || (position > 0 && rowAt(contracts, position - 1).start() >= start)
            || !validInputs(parameters) || (failure !== "Never" && failure !== "MayFail")
            || (affinity !== "Independent" && affinity !== "CallingThread") || !validFlag(reentrant)
            || (obligation !== null && !validLabel(obligation))) return problems.invalid(InputIssue.external(key));
        const arity = inputCount(parameters);
        if (!problems.admitRows(arity)) return null;
        let admitted = createList<ExternalParameter>();
        let unsafe = obligation !== null;
        for (let slot: uint32 = 0; slot < arity; slot += 1) {
            const input = inputAt(parameters, slot);
            const parameter = input === null ? null : readParameter(input);
            if (parameter === null) return problems.invalid(InputIssue.external(key));
            if (parameter.condition() !== "None") unsafe = true;
            appendRow(admitted, parameter);
        }
        appendRow(contracts, new ExternalRules(revision, start, admitted, failure, affinity, reentrant, obligation, unsafe));
    }
    return contracts;
}
