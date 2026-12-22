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

export class SourceProject {
    readonly application: boolean;
    readonly prelude: boolean;
    limits: InputLimits;
    inputs: List<SourceInput>;
    roots: List<ModuleKey>;
    mappings: List<Route>;

    constructor(application: boolean, prelude: boolean) {
        this.application = application;
        this.prelude = prelude;
        this.limits = new InputLimits();
        this.inputs = createList<SourceInput>();
        this.roots = createList<ModuleKey>();
        this.mappings = createList<Route>();
    }

    module(this: mut<SourceProject>, key: ModuleKey, bytes: owned<InputBytes>): void {
        appendRow(this.inputs, new SourceInput(key, move(bytes)));
    }

    root(this: mut<SourceProject>, key: ModuleKey): void { appendRow(this.roots, key); }
    mapping(this: mut<SourceProject>, route: Route): void { appendRow(this.mappings, route); }

    // The next functions add to what was added last.
    lastModule(this: mut<SourceProject>): mut<SourceInput, this> { return lastRow(this.inputs); }

    lastContract(this: mut<SourceProject>): mut<ModuleContract, this> {
        let input = this.lastModule();
        if (input.contract === null) throw new Error("The module has no contract");
        return input.contract;
    }

    lastOperation(this: mut<SourceProject>): mut<ContractOperation, this> { return lastRow(this.lastContract().operations); }
}
