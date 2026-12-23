// The one contract of an external operation, made from what is stated about it. Every stage reads this and no statement.
import type { Id } from "../base/id.js";
import { type borrow, is, move, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { AboveMinimum, type AllowedValue, type Condition, type Write } from "./facts.js";

export class ParameterRule {
    readonly normal: Write;
    readonly failure: Write;
    readonly retained: boolean;
    readonly condition: Condition;
    // Null if every value is allowed.
    private readonly values: List<AllowedValue> | null;

    constructor(normal: Write, failure: Write, retained: boolean, condition: Condition, values: owned<List<AllowedValue> | null>) {
        this.normal = normal;
        this.failure = failure;
        this.retained = retained;
        this.condition = condition;
        this.values = move(values);
    }

    excludesMinimum(): boolean { return is<AboveMinimum>(this.condition); }
    limited(): boolean { return this.values !== null; }
    valueCount(): uint32 { return this.values === null ? 0 : rowCount(this.values); }

    value(slot: uint32): AllowedValue | null {
        return this.values === null ? null : rowAt(this.values, slot);
    }

    copied(): ParameterRule {
        let values: List<AllowedValue> | null = null;
        if (this.values !== null) {
            let rows = createList<AllowedValue>();
            for (let slot: uint32 = 0; slot < rowCount(this.values); slot += 1) appendRow(rows, rowAt(this.values, slot));
            values = move(rows);
        }
        return new ParameterRule(this.normal, this.failure, this.retained, this.condition, move(values));
    }
}

export class OperationRule implements ImplicitlyCopyable {
    readonly mayFail: boolean;
    // Whether it can return.
    readonly ends: boolean;
    // Every thread can call it.
    readonly independent: boolean;
    // What the author of the program has to acknowledge for the whole operation.
    readonly condition: string | null;
    // Why no program can use the operation yet, or null.
    readonly unsupported: string | null;

    constructor(mayFail: boolean, ends: boolean, independent: boolean, condition: string | null, unsupported: string | null) {
        this.mayFail = mayFail;
        this.ends = ends;
        this.independent = independent;
        this.condition = condition;
        this.unsupported = unsupported;
    }
}

export type RulesId = Id<ExternalRules>;

export class ExternalRules {
    readonly id: string;
    readonly effects: OperationRule;
    // The operation or one of its inputs has a condition, so its use has to be acknowledged.
    readonly unsafe: boolean;
    // Null for a function and a constructor.
    readonly receiver: ParameterRule | null;
    private readonly parameters: List<ParameterRule>;

    constructor(id: string, effects: OperationRule, receiver: owned<ParameterRule | null>, parameters: owned<List<ParameterRule>>) {
        let unsafe = effects.condition !== null || (receiver !== null && receiver.condition !== null);
        for (let slot: uint32 = 0; slot < rowCount(parameters); slot += 1) {
            if (rowAt(parameters, slot).condition !== null) unsafe = true;
        }
        this.id = id;
        this.effects = effects;
        this.unsafe = unsafe;
        this.receiver = move(receiver);
        this.parameters = move(parameters);
    }

    copied(): ExternalRules {
        let rows = createList<ParameterRule>();
        for (let slot: uint32 = 0; slot < this.parameterCount(); slot += 1) appendRow(rows, rowAt(this.parameters, slot).copied());
        const receiver = this.receiver === null ? null : this.receiver.copied();
        return new ExternalRules(this.id, this.effects, move(receiver), move(rows));
    }

    parameterCount(): uint32 { return rowCount(this.parameters); }

    // The rule of an input of a call, in which the receiver comes first.
    input(position: owned<uint32>): borrow<ParameterRule> {
        if (this.receiver === null) return rowAt(this.parameters, position);
        return position === 0 ? this.receiver : rowAt(this.parameters, position - 1);
    }

    parameter(slot: owned<uint32>): borrow<ParameterRule> { return rowAt(this.parameters, slot); }

    // Some input takes only certain values, which a function type cannot say.
    limited(): boolean {
        for (let slot: uint32 = 0; slot < this.parameterCount(); slot += 1) if (rowAt(this.parameters, slot).limited()) return true;
        return false;
    }
}
