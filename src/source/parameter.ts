import { is, type ImplicitlyCopyable } from "../platform/core.js";
import { validLabel } from "../platform/text.js";
import { validFlag } from "./project.js";
import { type Callback, callbackNamed, type Write, writeNamed } from "./provider-effects.js";

export class ExcludeSignedMinimum implements ImplicitlyCopyable {}

export class Residual implements ImplicitlyCopyable {
    readonly obligation: string;
    constructor(obligation: string) { this.obligation = obligation; }
}

type Condition = ExcludeSignedMinimum | Residual | null;

export class ParameterRule implements ImplicitlyCopyable {
    readonly normal: Write;
    readonly failure: Write;
    readonly retained: boolean;
    readonly callback: Callback;
    private readonly condition: Condition;

    constructor(normal: Write, failure: Write, retained: boolean, callback: Callback, condition: Condition) {
        this.normal = normal;
        this.failure = failure;
        this.retained = retained;
        this.callback = callback;
        this.condition = condition;
    }

    unsafe(): boolean { return this.condition !== null; }
    excludesMinimum(): boolean { return is<ExcludeSignedMinimum>(this.condition); }
}

// The rule with the condition that a contract names, or null if there is no such condition.
export function conditioned(rule: ParameterRule, name: string, obligation: string | null): ParameterRule | null {
    let condition: Condition = null;
    if (name === "Residual") {
        if (obligation === null || !validLabel(obligation)) return null;
        condition = new Residual(obligation);
    } else if (obligation !== null) return null;
    else if (name === "ExcludeSignedMinimum") condition = new ExcludeSignedMinimum();
    else if (name !== "None") return null;
    return new ParameterRule(rule.normal, rule.failure, rule.retained, rule.callback, condition);
}

// The rule that a contract describes, or null if a name is not known.
export function parameterNamed(normal: string, failure: string, retained: boolean, callback: string): ParameterRule | null {
    const success = writeNamed(normal);
    const fault = writeNamed(failure);
    const called = callbackNamed(callback);
    if (success === null || fault === null || called === null || !validFlag(retained)) return null;
    return new ParameterRule(success, fault, retained, called, null);
}
