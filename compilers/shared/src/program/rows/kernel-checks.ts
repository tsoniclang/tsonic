import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Origin } from "../../core/storage/origin.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";

export class FeatureTest implements ImplicitlyCopyable {
    readonly name: string;
    readonly positive: boolean;

    constructor(name: owned<string>, positive: boolean) {
        this.name = name;
        this.positive = positive;
    }
}

// Only calls with literal operands and choices decided by the device need a row.
export class KernelChecks {
    private byOperation: PairIndex;
    private literals: List<ConstantId>;
    private choices: List<FeatureTest>;

    constructor() {
        this.byOperation = new PairIndex();
        this.literals = createList<ConstantId>();
        this.choices = createList<FeatureTest>();
    }

    noteLiteral(this: mut<KernelChecks>, operation: OperationId, value: ConstantId): void {
        if (this.byOperation.insert(operation.position, 0, rowCount(this.literals)) === null) {
            appendRow(this.literals, value);
        }
    }

    literal(operation: OperationId): ConstantId | null {
        const index = this.byOperation.lookup(operation.position, 0);
        return index === null ? null : rowAt(this.literals, index);
    }

    noteChoice(this: mut<KernelChecks>, operation: OperationId, test: FeatureTest): void {
        if (this.byOperation.insert(operation.position, 1, rowCount(this.choices)) === null) {
            appendRow(this.choices, test);
        }
    }

    choice(operation: OperationId): FeatureTest | null {
        const index = this.byOperation.lookup(operation.position, 1);
        return index === null ? null : rowAt(this.choices, index);
    }
}

// A guard is zero for always, otherwise one plus an index in the launch.
export class FeatureGuard implements ImplicitlyCopyable {
    readonly name: string;
    readonly positive: boolean;
    readonly outer: uint32;

    constructor(name: owned<string>, positive: boolean, outer: uint32) {
        this.name = name;
        this.positive = positive;
        this.outer = outer;
    }
}

export class FeatureUse implements ImplicitlyCopyable {
    readonly name: string;
    readonly guard: uint32;

    constructor(name: owned<string>, guard: uint32) {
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

    constructor(capture: uint32, path: uint32, role: owned<string>, guard: uint32, site: Origin) {
        this.capture = capture;
        this.path = path;
        this.role = role;
        this.guard = guard;
        this.site = site;
    }
}

export class KernelPlan {
    private calls: PairIndex;
    queries: List<FeatureUse>;
    guards: List<FeatureGuard>;
    requirements: List<FeatureUse>;
    private paths: PairIndex;
    fields: List<CaptureField>;
    // One-based links in insertion order for each (capture, path). A zero ends the list.
    private starts: PairIndex;
    private tails: Uint32Vector;
    private links: Uint32Vector;
    accesses: List<KernelAccess>;

    constructor() {
        this.calls = new PairIndex();
        this.queries = createList<FeatureUse>();
        this.guards = createList<FeatureGuard>();
        this.requirements = createList<FeatureUse>();
        this.paths = new PairIndex();
        this.fields = createList<CaptureField>();
        this.starts = new PairIndex();
        this.tails = new Uint32Vector(0xffff_ffff);
        this.links = new Uint32Vector(0xffff_ffff);
        this.accesses = createList<KernelAccess>();
    }

    // A device instance may be visited with different guards in different launches.
    noteCall(this: mut<KernelPlan>, device: uint32, operation: OperationId): void {
        this.calls.insert(device, operation.position, 0);
    }

    usesCall(device: uint32, operation: OperationId): boolean {
        return this.calls.lookup(device, operation.position) !== null;
    }

    part(outer: uint32, position: uint32): uint32 | null {
        return this.paths.lookup(outer, position);
    }

    field(this: mut<KernelPlan>, outer: uint32, position: uint32): uint32 {
        const prior = this.paths.insert(outer, position, rowCount(this.fields) + 1);
        if (prior !== null) {
            return prior;
        }
        appendRow(this.fields, new CaptureField(outer, position));
        return rowCount(this.fields);
    }

    firstAccess(capture: uint32, path: uint32): uint32 {
        return this.starts.lookup(capture, path) ?? 0;
    }
    nextAccess(link: uint32): uint32 {
        return this.links.at(link - 1);
    }

    record(this: mut<KernelPlan>, use: KernelAccess): void {
        appendRow(this.accesses, use);
        const link = rowCount(this.accesses);
        this.links.append(0);
        const first = this.starts.insert(use.capture, use.path, link);
        this.tails.append(link);
        if (first === null) {
            return;
        }
        const last = this.tails.at(first - 1);
        this.links.replace(last - 1, link);
        this.tails.replace(first - 1, link);
    }

    query(this: mut<KernelPlan>, name: string, guard: uint32): void {
        for (let i: uint32 = 0; i < rowCount(this.queries); i += 1) {
            const use = rowAt(this.queries, i);
            if (use.name === name && use.guard === guard) {
                return;
            }
        }
        appendRow(this.queries, new FeatureUse(name, guard));
    }

    // Zero is unanswered. Only one enabled occurrence of a name supplies the answer.
    answer(answers: Uint32Vector, name: string): boolean | null {
        for (let i: uint32 = 0; i < rowCount(this.queries); i += 1) {
            if (answers.at(i) !== 0 && rowAt(this.queries, i).name === name) {
                return answers.at(i) === 1;
            }
        }
        return null;
    }

    enabled(answers: Uint32Vector, guard: uint32): boolean {
        for (let current = guard; current !== 0;) {
            const test = rowAt(this.guards, current - 1);
            const answer = this.answer(answers, test.name);
            if (answer === null || answer !== test.positive) {
                return false;
            }
            current = test.outer;
        }
        return true;
    }

    question(answers: Uint32Vector): uint32 | null {
        for (let i: uint32 = 0; i < rowCount(this.queries); i += 1) {
            const use = rowAt(this.queries, i);
            if (this.answer(answers, use.name) === null && this.enabled(answers, use.guard)) {
                return i;
            }
        }
        return null;
    }

    // Null means that two enclosing tests require opposite answers to the same question.
    guard(this: mut<KernelPlan>, outer: uint32, name: string, positive: boolean): uint32 | null {
        for (let key = outer; key !== 0;) {
            const condition = rowAt(this.guards, key - 1);
            if (condition.name === name) {
                return condition.positive === positive ? outer : null;
            }
            key = condition.outer;
        }
        appendRow(this.guards, new FeatureGuard(name, positive, outer));
        return rowCount(this.guards);
    }

    require(this: mut<KernelPlan>, name: string, guard: uint32): void {
        for (let i: uint32 = 0; i < rowCount(this.requirements); i += 1) {
            const use = rowAt(this.requirements, i);
            if (use.guard === guard && use.name === name) {
                return;
            }
        }
        appendRow(this.requirements, new FeatureUse(name, guard));
    }
}
