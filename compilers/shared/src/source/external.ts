import { AboveMinimum, type Condition, None } from "./conditions.js";
// The one contract of an external operation, made from what is stated about it. Every stage reads this and no statement.
import type { Id } from "../base/identity/id.js";
import { type borrow, is, move, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
export { type BoundedInput, boundFresh, boundReceiver } from "./facts.js";
import type { Item } from "./items.js";
import { AnyThread, Ends, Fails, Reenters, Requires, RuntimeRole, subjectWhole, roleTargetLinux } from "./facts.js";
import { type CallbackExecutor, type BoundedInput, type AllowedValue, type Write, Writes } from "./facts.js";

// A system decision may remove an import before the reader runs. Require the
// full non-failing, unconditional contract at that point and at final admission.
export function systemContract(item: Item): boolean {
    let role = false;
    let pure = false;
    let independent = false;
    let safe = false;
    let direct = false;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!row.subject.same(subjectWhole)) {
            return false;
        }
        const fact = row.fact;
        if (is<RuntimeRole>(fact)) {
            role = roleTargetLinux.same(fact);
        } else if (is<Fails>(fact) && fact.name === "fails") {
            pure = !fact.possible;
        } else if (is<Reenters>(fact)) {
            direct = !fact.possible;
        } else if (is<AnyThread>(fact)) {
            independent = true;
        } else if (is<Requires>(fact)) {
            safe = is<None>(fact.evidence);
        } else if (!is<Ends>(fact) || !fact.possible) {
            return false;
        }
    }
    return role && pure && independent && safe && direct;
}

// What becomes of an input: whether the operation keeps it, and whether it gets a copy.
export class Passing implements ImplicitlyCopyable {
    readonly executor: CallbackExecutor | null;
    readonly retained: boolean;
    readonly plain: boolean;

    readonly byteCount: uint32 | null;

    readonly bound: BoundedInput | null;

    constructor(
        retained: boolean,
        plain: boolean,
        byteCount: uint32 | null,
        bound: BoundedInput | null,
        executor: CallbackExecutor | null,
    ) {
        this.executor = executor;
        this.bound = bound;
        this.byteCount = byteCount;
        this.retained = retained;
        this.plain = plain;
    }
}

export class CallTiming implements ImplicitlyCopyable {
    readonly later: boolean;
    readonly overlapping: boolean;

    constructor(later: boolean, overlapping: boolean) {
        this.later = later;
        this.overlapping = overlapping;
    }
}

// The calls of the functions that the operation gets through an input.
export class CallRule implements ImplicitlyCopyable {
    // Somebody has said something about them.
    readonly stated: boolean;
    // The operation can call them after it has returned.
    readonly later: boolean;
    // Explicit overlap contradicts a mutable callback at admission. Missing times instead refuse use.
    readonly overlapping: boolean;
    // Why no function can be given, or null.
    readonly refusal: string | null;

    readonly kernel: boolean;
    readonly foreign: boolean;

    constructor(stated: boolean, timing: CallTiming, refusal: owned<string | null>, kernel: boolean, foreign: boolean) {
        this.foreign = foreign;
        this.kernel = kernel;
        this.stated = stated;
        this.later = timing.later;
        this.overlapping = timing.overlapping;
        this.refusal = refusal;
    }
}

export class ParameterRule {
    readonly executor: CallbackExecutor | null;
    readonly bound: BoundedInput | null;
    // The uint64 count input for a call-local byte range, or null for all other inputs.
    readonly byteCount: uint32 | null;
    readonly normal: Write;
    readonly failure: Write;
    readonly retained: boolean;
    // It is copied when it is given.
    readonly plain: boolean;
    readonly condition: Condition;
    readonly calls: CallRule;
    // Null if every value is allowed.
    private readonly values: List<AllowedValue> | null;

    sameExecutor(other: ParameterRule): boolean {
        const a = this.executor;
        const b = other.executor;
        if (a === null || b === null) {
            return a === null && b === null;
        }
        if (a.owner === null || b.owner === null) {
            return a.owner === null && b.owner === null && a.fresh === b.fresh;
        }
        return a.owner === b.owner;
    }

    constructor(
        writes: Writes,
        passing: Passing,
        condition: Condition,
        calls: CallRule,
        values: owned<List<AllowedValue> | null>,
    ) {
        this.byteCount = passing.byteCount;
        this.bound = passing.bound;
        this.executor = passing.executor;
        this.normal = writes.success;
        this.failure = writes.error;
        this.retained = passing.retained;
        this.plain = passing.plain;
        this.condition = condition;
        this.calls = calls;
        this.values = move(values);
    }

    excludesMinimum(): boolean {
        return is<AboveMinimum>(this.condition);
    }
    limited(): boolean {
        return this.values !== null;
    }
    valueCount(): uint32 {
        return this.values === null ? 0 : rowCount(this.values);
    }

    value(slot: uint32): AllowedValue | null {
        return this.values === null ? null : rowAt(this.values, slot);
    }

    copied(): ParameterRule {
        let values: List<AllowedValue> | null = null;
        if (this.values !== null) {
            let rows = createList<AllowedValue>();
            for (let slot: uint32 = 0; slot < rowCount(this.values); slot += 1) {
                appendRow(rows, rowAt(this.values, slot));
            }
            values = move(rows);
        }
        return new ParameterRule(
            new Writes(this.normal, this.failure),
            new Passing(this.retained, this.plain, this.byteCount, this.bound, this.executor),
            this.condition,
            this.calls,
            move(values),
        );
    }
}

// Present only when a class can occur on the device.
export class DeviceClass implements ImplicitlyCopyable {
    readonly encoded: boolean;
    readonly feature: string | null;

    constructor(encoded: boolean, feature: owned<string | null>) {
        this.encoded = encoded;
        this.feature = feature;
    }
}

export class DeviceOperation implements ImplicitlyCopyable {
    readonly role: string | null;
    readonly feature: string | null;
    readonly place: boolean;
    readonly implemented: boolean;

    constructor(role: owned<string | null>, feature: owned<string | null>, place: boolean, implemented: boolean) {
        this.role = role;
        this.feature = feature;
        this.place = place;
        this.implemented = implemented;
    }
}

export class ForeignLink implements ImplicitlyCopyable {
    readonly symbol: string;
    readonly archive: string;

    constructor(symbol: owned<string>, archive: owned<string>) {
        this.symbol = symbol;
        this.archive = archive;
    }
}

export class OperationSupport implements ImplicitlyCopyable {
    readonly statedRequires: boolean;
    readonly condition: string | null;
    readonly unsupported: string | null;

    readonly foreign: ForeignLink | null;
    readonly fixed: boolean;

    constructor(
        statedRequires: boolean,
        condition: owned<string | null>,
        unsupported: owned<string | null>,
        foreign: ForeignLink | null,
        fixed: boolean,
    ) {
        this.fixed = fixed;
        this.foreign = foreign;
        this.statedRequires = statedRequires;
        this.condition = condition;
        this.unsupported = unsupported;
    }
}

// A missing fact on delayed work must remain distinguishable until the result fields are known.
export class Failures implements ImplicitlyCopyable {
    readonly entry: boolean;
    readonly execution: boolean | null;
    readonly close: boolean | null;

    constructor(entry: boolean, execution: boolean | null, close: boolean | null) {
        this.entry = entry;
        this.execution = execution;
        this.close = close;
    }
}

export class OperationPlatform implements ImplicitlyCopyable {
    readonly device: DeviceOperation | null;
    readonly runtime: RuntimeRole | null;
    readonly noResultCalls: boolean;
    readonly needsExecutor: boolean;
    readonly reenters: boolean;

    constructor(
        device: DeviceOperation | null,
        runtime: RuntimeRole | null,
        noResultCalls: boolean,
        needsExecutor: boolean,
        reenters: boolean,
    ) {
        this.reenters = reenters;
        this.device = device;
        this.runtime = runtime;
        this.noResultCalls = noResultCalls;
        this.needsExecutor = needsExecutor;
    }
}

export class OperationRule implements ImplicitlyCopyable {
    readonly mayFail: boolean;
    readonly executionMayFail: boolean;
    readonly closeMayFail: boolean;
    readonly statedWork: boolean;
    // Whether it can return. Null if its result is a type parameter and nobody has said it.
    readonly ends: boolean | null;
    // Every thread can call it.
    readonly independent: boolean;
    // What the author of the program has to acknowledge for the whole operation.
    readonly statedRequires: boolean;
    readonly condition: string | null;
    // Why no program can use the operation yet, or null.
    readonly unsupported: string | null;

    readonly device: DeviceOperation | null;
    readonly runtime: RuntimeRole | null;
    readonly foreign: ForeignLink | null;
    readonly fixed: boolean;
    readonly noResultCalls: boolean;
    readonly needsExecutor: boolean;
    // It can call the program before it returns, and the end of a value of the program is such a call.
    readonly reenters: boolean;

    constructor(
        failures: Failures,
        ends: boolean | null,
        independent: boolean,
        support: OperationSupport,
        platform: OperationPlatform,
    ) {
        this.runtime = platform.runtime;
        this.foreign = support.foreign;
        this.fixed = support.fixed;
        this.noResultCalls = platform.noResultCalls;
        this.needsExecutor = platform.needsExecutor;
        this.reenters = platform.reenters;
        this.device = platform.device;
        this.mayFail = failures.entry;
        this.executionMayFail = failures.execution ?? true;
        this.closeMayFail = failures.close ?? true;
        this.statedWork = failures.execution !== null || failures.close !== null;
        this.ends = ends;
        this.independent = independent;
        this.statedRequires = support.statedRequires;
        this.condition = support.condition;
        this.unsupported = support.unsupported;
    }

    applied(ends: boolean | null, reason: string | null, work: boolean): OperationRule {
        const failure = new Failures(this.mayFail, work && this.executionMayFail, work && this.closeMayFail);
        const support = new OperationSupport(this.statedRequires, this.condition, reason, this.foreign, this.fixed);
        const platform = new OperationPlatform(
            this.device,
            this.runtime,
            this.noResultCalls,
            this.needsExecutor,
            this.reenters,
        );
        return new OperationRule(failure, ends, this.independent, support, platform);
    }
}

// The calls of the functions that come to one place of the result.
export class PlaceRule implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly calls: CallRule;

    constructor(number: uint32, calls: CallRule) {
        this.number = number;
        this.calls = calls;
    }
}

export class InputRules {
    readonly parameters: List<ParameterRule>;
    // Only the places with a statement.
    private readonly places: List<PlaceRule>;

    constructor(parameters: owned<List<ParameterRule>>, places: owned<List<PlaceRule>>) {
        this.parameters = move(parameters);
        this.places = move(places);
    }

    placeCount(): uint32 {
        return rowCount(this.places);
    }
    placeAt(index: uint32): borrow<PlaceRule, this> {
        return rowAt(this.places, index);
    }

    place(number: uint32): CallRule {
        for (let index: uint32 = 0; index < rowCount(this.places); index += 1) {
            const row: PlaceRule = rowAt(this.places, index);
            if (row.number === number) {
                return row.calls;
            }
        }
        return new CallRule(
            false,
            new CallTiming(false, false),
            "nothing says how a function that its result gets is called",
            false,
            false,
        );
    }

    copied(): InputRules {
        let parameters = createList<ParameterRule>();
        for (let slot: uint32 = 0; slot < rowCount(this.parameters); slot += 1) {
            appendRow(parameters, rowAt(this.parameters, slot).copied());
        }
        let places = createList<PlaceRule>();
        for (let index: uint32 = 0; index < rowCount(this.places); index += 1) {
            appendRow(places, rowAt(this.places, index));
        }
        return new InputRules(move(parameters), move(places));
    }
}

export type RulesId = Id<ExternalRules>;

export class ExternalRules {
    readonly id: string;
    // A library says it in its description, and not the author of a file.
    readonly described: boolean;
    readonly effects: OperationRule;
    // The operation or one of its inputs has a condition, so its use has to be acknowledged.
    readonly unsafe: boolean;
    // Null for a function and a constructor.
    readonly receiver: ParameterRule | null;
    readonly inputs: InputRules;

    constructor(
        id: owned<string>,
        described: boolean,
        effects: OperationRule,
        receiver: owned<ParameterRule | null>,
        inputs: owned<InputRules>,
    ) {
        let unsafe = effects.condition !== null || (receiver !== null && receiver.condition !== null);
        for (let slot: uint32 = 0; slot < rowCount(inputs.parameters); slot += 1) {
            if (rowAt(inputs.parameters, slot).condition !== null) {
                unsafe = true;
            }
        }
        this.id = id;
        this.described = described;
        this.effects = effects;
        this.unsafe = unsafe;
        this.receiver = move(receiver);
        this.inputs = move(inputs);
    }

    copied(): ExternalRules {
        return this.applied(this.effects);
    }

    // The same contract with other effects.
    applied(effects: OperationRule): ExternalRules {
        return this.copyWith(this.id, effects);
    }

    linked(id: string): ExternalRules {
        return this.copyWith(id, this.effects);
    }

    private copyWith(id: string, effects: OperationRule): ExternalRules {
        const receiver = this.receiver === null ? null : this.receiver.copied();
        return new ExternalRules(id, this.described, effects, move(receiver), this.inputs.copied());
    }

    parameterCount(): uint32 {
        return rowCount(this.inputs.parameters);
    }

    // The rule of an input of a call, in which the receiver comes first.
    input(position: owned<uint32>): borrow<ParameterRule> {
        if (this.receiver === null) {
            return rowAt(this.inputs.parameters, position);
        }
        return position === 0 ? this.receiver : rowAt(this.inputs.parameters, position - 1);
    }

    parameter(slot: owned<uint32>): borrow<ParameterRule> {
        return rowAt(this.inputs.parameters, slot);
    }

    // A function type cannot state a value restriction or a transfer to another thread.
    limited(): boolean {
        for (let slot: uint32 = 0; slot < this.parameterCount(); slot += 1) {
            const rule = this.parameter(slot);
            if (rule.limited() || rule.bound !== null || rule.executor !== null || rule.calls.foreign) {
                return true;
            }
        }
        return false;
    }
}
