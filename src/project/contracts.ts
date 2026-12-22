import { attachRecord, attachedRecord, present, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { InputIssue } from "../diagnostics/input.js";
import { type Problems } from "../diagnostics/admission.js";
import { ExternalRules } from "../source/external.js";
import { ExcludeSignedMinimum, ExternalParameter, ParameterRule, Residual } from "../source/parameter.js";
import { duringCall, noCallback, OperationEffects, payload, read, retainedCall, whole,
    type Write } from "../source/provider-effects.js";
import type { ExternalAffinity, ExternalFailure, ExternalWrite } from "../platform/vocabulary.js";
import { ModuleKey, validFlag } from "../source/project.js";
import { move, isUint32, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { type InputList, inputAt, inputCount, validInputs } from "../platform/input.js";
import { appendRow, createList, rowAt, type List } from "../platform/list.js";
import { type SourceText, validLabel } from "../platform/text.js";

// Keep raw host values intact until the contract and its parameters are checked.
export class ExternalBehavior implements ImplicitlyCopyable {
    readonly failure: ExternalFailure;
    readonly affinity: ExternalAffinity;
    readonly reentrant: boolean;
    readonly obligation: string | null;

    constructor(failure: ExternalFailure, affinity: ExternalAffinity, reentrant: boolean, obligation: string | null) {
        this.failure = failure;
        this.affinity = affinity;
        this.reentrant = reentrant;
        this.obligation = obligation;
    }
}

class ExternalOperationFields {
    readonly start: uint32;
    readonly parameters: InputList<ExternalParameter>;
    readonly behavior: ExternalBehavior;

    constructor(start: uint32, parameters: owned<InputList<ExternalParameter>>, behavior: ExternalBehavior) {
        this.start = start;
        this.parameters = move(parameters);
        this.behavior = behavior;
    }
}

export class ExternalOperation {
    private readonly slot: PrivateRecord<ExternalOperationFields>;

    constructor(start: uint32, parameters: owned<InputList<ExternalParameter>>, behavior: ExternalBehavior) {
        const fields = new ExternalOperationFields(start, move(parameters), behavior);
        this.slot = storeRecord("ExternalOperation", move(fields));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static present(value: ExternalOperation): boolean {
        return present(value, "ExternalOperation") && attachedRecord(value, value.slot);
    }

    start(): uint32 { return readRecord(this, this.slot, "ExternalOperation").start; }
    parameters(): borrow<InputList<ExternalParameter>> { return readRecord(this, this.slot, "ExternalOperation").parameters; }
    failure(): ExternalFailure { return readRecord(this, this.slot, "ExternalOperation").behavior.failure; }
    affinity(): ExternalAffinity { return readRecord(this, this.slot, "ExternalOperation").behavior.affinity; }
    reentrant(): boolean { return readRecord(this, this.slot, "ExternalOperation").behavior.reentrant; }
    obligation(): string | null { return readRecord(this, this.slot, "ExternalOperation").behavior.obligation; }
}

class ExternalModuleFields {
    readonly key: ModuleKey;
    readonly revision: string;
    readonly text: string;
    readonly operations: InputList<ExternalOperation>;

    constructor(key: ModuleKey, revision: string, text: string, operations: owned<InputList<ExternalOperation>>) {
        this.key = key;
        this.revision = revision;
        this.text = text;
        this.operations = move(operations);
    }
}

export class ExternalModule {
    private readonly slot: PrivateRecord<ExternalModuleFields>;

    constructor(key: ModuleKey, revision: string, text: string, operations: owned<InputList<ExternalOperation>>) {
        this.slot = storeRecord("ExternalModule", new ExternalModuleFields(key, revision, text,
            move(operations)));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static present(value: ExternalModule): boolean {
        return present(value, "ExternalModule") && attachedRecord(value, value.slot);
    }

    key(): ModuleKey { return readRecord(this, this.slot, "ExternalModule").key; }
    revision(): string { return readRecord(this, this.slot, "ExternalModule").revision; }
    text(): string { return readRecord(this, this.slot, "ExternalModule").text; }
    operations(): borrow<InputList<ExternalOperation>> { return readRecord(this, this.slot, "ExternalModule").operations; }
}

function write(value: ExternalWrite): Write | null {
    if (value === "None") return read;
    if (value === "Contents") return payload;
    if (value === "Replace") return whole;
    return null;
}

function readParameter(input: ExternalParameter): ParameterRule | null {
    if (!ExternalParameter.present(input)) return null;
    const normal = write(input.normalWrite());
    const failure = write(input.failureWrite());
    const retained = input.retained();
    const callback = input.callback();
    const condition = input.condition();
    const obligation = input.obligation();
    if (normal === null || failure === null || !validFlag(retained)
        || (callback !== "Never" && callback !== "DuringCall" && callback !== "Retained")
        || (condition !== "None" && condition !== "Residual" && condition !== "ExcludeSignedMinimum")
        || (condition === "Residual" ? obligation === null || !validLabel(obligation) : obligation !== null)) return null;
    const calls = callback === "Never" ? noCallback : callback === "Retained" ? retainedCall : duringCall;
    if (obligation !== null) return new ParameterRule(normal, failure, retained, calls, new Residual(obligation));
    if (condition === "ExcludeSignedMinimum") {
        return new ParameterRule(normal, failure, retained, calls, new ExcludeSignedMinimum());
    }
    return new ParameterRule(normal, failure, retained, calls, null);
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
        let admitted = createList<ParameterRule>();
        let unsafeParameter = false;
        for (let slot: uint32 = 0; slot < arity; slot += 1) {
            const input = inputAt(parameters, slot);
            const parameter = input === null ? null : readParameter(input);
            if (parameter === null) return problems.invalid(InputIssue.external(key));
            if (parameter.unsafe()) unsafeParameter = true;
            appendRow(admitted, parameter);
        }
        const effects = new OperationEffects(failure === "MayFail", affinity === "Independent", reentrant,
            obligation, unsafeParameter);
        appendRow(contracts, new ExternalRules(revision, start, move(admitted), effects));
    }
    return move(contracts);
}
