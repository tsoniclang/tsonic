import { Error, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { InputBytes } from "../platform/input.js";
import { appendRow, createList, editRow, rowCount, type List } from "../platform/list.js";
import { Route } from "../source/catalog.js";
import type { AnalysisLimits, EvaluationLimits, SourceLimits } from "../source/limits.js";
import type { ParameterRule } from "../source/parameter.js";
import { type ModuleKey, SourcePaths } from "../source/project.js";

// What the caller wrote. Nothing here has been checked.

// `parameters` has null for a description that names something unknown.
export class ContractOperation {
    readonly start: uint32;
    readonly mayFail: boolean;
    readonly independent: boolean;
    readonly reentrant: boolean;
    obligation: string | null;
    parameters: List<ParameterRule | null>;

    constructor(start: uint32, mayFail: boolean, independent: boolean, reentrant: boolean) {
        this.start = start;
        this.mayFail = mayFail;
        this.independent = independent;
        this.reentrant = reentrant;
        this.obligation = null;
        this.parameters = createList<ParameterRule | null>();
    }
}

// The key and the text say for which module, and for which state of it, the contract was written.
export class ModuleContract {
    readonly key: ModuleKey;
    readonly revision: string;
    readonly text: string;
    operations: List<ContractOperation>;

    constructor(key: ModuleKey, revision: string, text: string) {
        this.key = key;
        this.revision = revision;
        this.text = text;
        this.operations = createList<ContractOperation>();
    }
}

export class SourceInput {
    readonly key: ModuleKey;
    paths: SourcePaths;
    readonly bytes: InputBytes;
    contract: ModuleContract | null;

    constructor(key: ModuleKey, bytes: owned<InputBytes>) {
        this.key = key;
        this.paths = new SourcePaths(key.module, key.module);
        this.bytes = move(bytes);
        this.contract = null;
    }
}

export class InputLimits {
    source: SourceLimits | null;
    analysis: AnalysisLimits | null;
    evaluation: EvaluationLimits | null;

    constructor() {
        this.source = null;
        this.analysis = null;
        this.evaluation = null;
    }
}

function lastRow<Row>(rows: mut<List<Row>>): mut<Row, rows> {
    const count = rowCount(rows);
    if (count === 0) throw new Error("Nothing was added before");
    return editRow(rows, count - 1);
}

// Nothing has this path, or nothing supplies this library. Only a library name has a reason.
export class Refusal {
    readonly owner: string;
    readonly text: string;
    readonly library: boolean;
    readonly reason: string | null;

    constructor(owner: string, text: string, library: boolean, reason: string | null) {
        this.owner = owner;
        this.text = text;
        this.library = library;
        this.reason = reason;
    }
}

export class ProjectInput {
    readonly application: boolean;
    readonly prelude: boolean;
    limits: InputLimits;
    inputs: List<SourceInput>;
    roots: List<ModuleKey>;
    mappings: List<Route>;
    restrictions: List<ModuleKey>;
    refusals: List<Refusal>;
    // Modules before this position were read already. Then roots and limits are fixed.
    private settled: uint32;
    private begun: boolean;
    // The first thing that was changed after its time.
    late: string | null;

    constructor(application: boolean, prelude: boolean) {
        this.application = application;
        this.prelude = prelude;
        this.limits = new InputLimits();
        this.inputs = createList<SourceInput>();
        this.roots = createList<ModuleKey>();
        this.mappings = createList<Route>();
        this.restrictions = createList<ModuleKey>();
        this.refusals = createList<Refusal>();
        this.settled = 0;
        this.begun = false;
        this.late = null;
    }

    // True for the first time.
    settle(this: mut<ProjectInput>): boolean {
        const first = !this.begun;
        this.settled = rowCount(this.inputs);
        this.begun = true;
        return first;
    }

    private fixed(this: mut<ProjectInput>, field: string): void {
        if (this.begun && this.late === null) this.late = field;
    }

    module(this: mut<ProjectInput>, key: ModuleKey, bytes: owned<InputBytes>): void {
        appendRow(this.inputs, new SourceInput(key, move(bytes)));
    }

    root(this: mut<ProjectInput>, key: ModuleKey): void {
        this.fixed("root");
        appendRow(this.roots, key);
    }

    limit(this: mut<ProjectInput>): mut<InputLimits, this> {
        this.fixed("limits");
        return this.limits;
    }

    mapping(this: mut<ProjectInput>, route: Route): void { appendRow(this.mappings, route); }
    restrict(this: mut<ProjectInput>, key: ModuleKey): void { appendRow(this.restrictions, key); }
    refuse(this: mut<ProjectInput>, refusal: owned<Refusal>): void { appendRow(this.refusals, move(refusal)); }

    // The next functions add to what was added last.
    lastModule(this: mut<ProjectInput>): mut<SourceInput, this> {
        if (rowCount(this.inputs) === this.settled) throw new Error("Nothing was added before");
        return lastRow(this.inputs);
    }

    lastContract(this: mut<ProjectInput>): mut<ModuleContract, this> {
        let input = this.lastModule();
        if (input.contract === null) throw new Error("The module has no contract");
        return input.contract;
    }

    lastOperation(this: mut<ProjectInput>): mut<ContractOperation, this> { return lastRow(this.lastContract().operations); }
}
