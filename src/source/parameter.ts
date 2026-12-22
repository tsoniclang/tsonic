import { attach, attached, inspect, present, protect, type PrivateValue } from "../platform/private.js";
import type { ExternalCallback, ExternalCondition, ExternalWrite } from "../platform/vocabulary.js";
import { is, type ImplicitlyCopyable } from "../platform/core.js";
import type { Callback, Write } from "./provider-effects.js";

// Keep both raw spellings until the untyped host input has been admitted.
export class ExternalWrites implements ImplicitlyCopyable {
    readonly normal: ExternalWrite;
    readonly failure: ExternalWrite;

    constructor(normal: ExternalWrite, failure: ExternalWrite) {
        this.normal = normal;
        this.failure = failure;
    }
}

class ExternalParameterFields implements ImplicitlyCopyable {
    readonly normal: ExternalWrite;
    readonly failure: ExternalWrite;
    readonly retained: boolean;
    readonly callback: ExternalCallback;
    readonly condition: ExternalCondition;
    readonly obligation: string | null;

    constructor(writes: ExternalWrites, retained: boolean, callback: ExternalCallback,
        condition: ExternalCondition, obligation: string | null) {
        this.normal = writes.normal;
        this.failure = writes.failure;
        this.retained = retained;
        this.callback = callback;
        this.condition = condition;
        this.obligation = obligation;
    }
}

export class ExternalParameter implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ExternalParameterFields>;

    constructor(writes: ExternalWrites, retained: boolean, callback: ExternalCallback,
        condition: ExternalCondition, obligation: string | null) {
        this.slot = protect("ExternalParameter", new ExternalParameterFields(writes, retained,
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

    parameter(): ExternalParameter {
        const writes = new ExternalWrites(this.normal.name(), this.failure.name());
        const constraint = this.condition;
        const callback = this.callback.name();
        if (constraint === null) return new ExternalParameter(writes, this.retained, callback, "None", null);
        if (is<Residual>(constraint)) {
            return new ExternalParameter(writes, this.retained, callback, "Residual", constraint.obligation);
        }
        return new ExternalParameter(writes, this.retained, callback, "ExcludeSignedMinimum", null);
    }
}
