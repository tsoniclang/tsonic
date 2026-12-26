import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";

export class FeatureTest implements ImplicitlyCopyable {
    readonly name: string;
    readonly positive: boolean;

    constructor(name: string, positive: boolean) {
        this.name = name;
        this.positive = positive;
    }
}

// Only calls with literal operands and choices decided by the device need a row.
export class KernelChecks {
    private operations: PairIndex;
    private literals: List<string>;
    private choices: List<FeatureTest>;

    constructor() {
        this.operations = new PairIndex();
        this.literals = createList<string>();
        this.choices = createList<FeatureTest>();
    }

    noteLiteral(this: mut<KernelChecks>, operation: OperationId, value: string): void {
        if (this.operations.insert(operation.position, 0, rowCount(this.literals)) === null) appendRow(this.literals, value);
    }

    literal(operation: OperationId): string | null {
        const index = this.operations.lookup(operation.position, 0);
        return index === null ? null : rowAt(this.literals, index);
    }

    noteChoice(this: mut<KernelChecks>, operation: OperationId, test: FeatureTest): void {
        if (this.operations.insert(operation.position, 1, rowCount(this.choices)) === null) appendRow(this.choices, test);
    }

    choice(operation: OperationId): FeatureTest | null {
        const index = this.operations.lookup(operation.position, 1);
        return index === null ? null : rowAt(this.choices, index);
    }
}

// A guard is zero for always, otherwise one plus an index in the launch.
export class FeatureGuard implements ImplicitlyCopyable {
    readonly name: string;
    readonly positive: boolean;
    readonly outer: uint32;

    constructor(name: string, positive: boolean, outer: uint32) {
        this.name = name;
        this.positive = positive;
        this.outer = outer;
    }
}

export class FeatureUse implements ImplicitlyCopyable {
    readonly name: string;
    readonly guard: uint32;

    constructor(name: string, guard: uint32) {
        this.name = name;
        this.guard = guard;
    }
}

export class CaptureField implements ImplicitlyCopyable {
    readonly outer: uint32;
    readonly position: uint32;

    constructor(outer: uint32, position: uint32) {
        this.outer = outer;
        this.position = position;
    }
}

// The path from a capture to a buffer is zero for the whole value, otherwise one plus a field index.
export class KernelAccess implements ImplicitlyCopyable {
    readonly capture: uint32;
    readonly path: uint32;
    readonly role: string;
    readonly guard: uint32;
    readonly site: Origin;

    constructor(capture: uint32, path: uint32, role: string, guard: uint32, site: Origin) {
        this.capture = capture;
        this.path = path;
        this.role = role;
        this.guard = guard;
        this.site = site;
    }
}

export class KernelPlan {
    queries: List<FeatureUse>;
    guards: List<FeatureGuard>;
    requirements: List<FeatureUse>;
    fields: List<CaptureField>;
    accesses: List<KernelAccess>;

    constructor() {
        this.queries = createList<FeatureUse>();
        this.guards = createList<FeatureGuard>();
        this.requirements = createList<FeatureUse>();
        this.fields = createList<CaptureField>();
        this.accesses = createList<KernelAccess>();
    }

    query(this: mut<KernelPlan>, name: string, guard: uint32): void {
        for (let i: uint32 = 0; i < rowCount(this.queries); i += 1) {
            const use = rowAt(this.queries, i);
            if (use.name === name && use.guard === guard) return;
        }
        appendRow(this.queries, new FeatureUse(name, guard));
    }

    // Zero is unanswered. Only one enabled occurrence of a name supplies the answer.
    answer(answers: Uint32Vector, name: string): boolean | null {
        for (let i: uint32 = 0; i < rowCount(this.queries); i += 1) {
            if (answers.at(i) !== 0 && rowAt(this.queries, i).name === name) return answers.at(i) === 1;
        }
        return null;
    }

    enabled(answers: Uint32Vector, guard: uint32): boolean {
        for (let current = guard; current !== 0; ) {
            const test = rowAt(this.guards, current - 1);
            const answer = this.answer(answers, test.name);
            if (answer === null || answer !== test.positive) return false;
            current = test.outer;
        }
        return true;
    }

    question(answers: Uint32Vector): uint32 | null {
        for (let i: uint32 = 0; i < rowCount(this.queries); i += 1) {
            const use = rowAt(this.queries, i);
            if (this.answer(answers, use.name) === null && this.enabled(answers, use.guard)) return i;
        }
        return null;
    }

    // Null means that two enclosing tests require opposite answers to the same question.
    guard(this: mut<KernelPlan>, outer: uint32, name: string, positive: boolean): uint32 | null {
        for (let key = outer; key !== 0; ) {
            const condition = rowAt(this.guards, key - 1);
            if (condition.name === name) return condition.positive === positive ? outer : null;
            key = condition.outer;
        }
        appendRow(this.guards, new FeatureGuard(name, positive, outer));
        return rowCount(this.guards);
    }

    require(this: mut<KernelPlan>, name: string, guard: uint32): void {
        for (let i: uint32 = 0; i < rowCount(this.requirements); i += 1) {
            const use = rowAt(this.requirements, i);
            if (use.guard === guard && use.name === name) return;
        }
        appendRow(this.requirements, new FeatureUse(name, guard));
    }
}
