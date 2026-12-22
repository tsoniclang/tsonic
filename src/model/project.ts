import { attach, attached, inspect, present, protect, type PrivateValue } from "../platform/private.js";
import type { ExternalRules } from "./external.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import { move, invalidRange, type borrow, type ImplicitlyCopyable, type int32, type owned, type uint32 } from "../platform/core.js";
import { compareText, type SourceText, validLabel } from "../platform/text.js";
import type { ModuleId } from "./ids.js";

// The seed can receive malformed inputs even at a typed project boundary.
export function validFlag(value: boolean): boolean {
    return value === true || value === false;
}

class ModuleKeyFields implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;

    constructor(packageInstance: string, module: string) {
        this.instance = packageInstance;
        this.module = module;
    }
}

export class ModuleKey implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ModuleKeyFields>;

    constructor(packageInstance: string, module: string) {
        this.slot = protect("ModuleKey", new ModuleKeyFields(packageInstance, module));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static valid(value: ModuleKey): boolean {
        if (!present(value, "ModuleKey") || !attached(value, value.slot)) return false;
        const key = inspect(value, value.slot, "ModuleKey");
        return validLabel(key.instance) && validLabel(key.module);
    }

    packageInstance(): string { return inspect(this, this.slot, "ModuleKey").instance; }
    module(): string { return inspect(this, this.slot, "ModuleKey").module; }

    compare(other: ModuleKey): int32 {
        const left = inspect(this, this.slot, "ModuleKey");
        const right = inspect(other, other.slot, "ModuleKey");
        const order = compareText(left.instance, right.instance);
        return order === 0 ? compareText(left.module, right.module) : order;
    }
}

class EvaluationLimitsFields implements ImplicitlyCopyable {
    readonly steps: uint32;
    readonly frames: uint32;
    readonly bytes: uint32;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.steps = steps;
        this.frames = frames;
        this.bytes = bytes;
    }
}

export class EvaluationLimits implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<EvaluationLimitsFields>;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.slot = protect("EvaluationLimits", new EvaluationLimitsFields(steps, frames, bytes));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static present(value: EvaluationLimits): boolean {
        return present(value, "EvaluationLimits") && attached(value, value.slot);
    }

    steps(): uint32 { return inspect(this, this.slot, "EvaluationLimits").steps; }
    frames(): uint32 { return inspect(this, this.slot, "EvaluationLimits").frames; }
    bytes(): uint32 { return inspect(this, this.slot, "EvaluationLimits").bytes; }
}

class ProjectLimitsFields implements ImplicitlyCopyable {
    readonly modules: uint32;
    readonly bytes: uint32;
    readonly nodes: uint32;
    readonly diagnostics: uint32;
    readonly depth: uint32;
    readonly work: uint32;
    readonly instances: uint32;
    readonly evaluation: EvaluationLimits;

    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32, depth: uint32, work: uint32,
        instances: uint32, evaluation: EvaluationLimits) {
        this.modules = modules;
        this.bytes = bytes;
        this.nodes = nodes;
        this.diagnostics = diagnostics;
        this.depth = depth;
        this.work = work;
        this.instances = instances;
        this.evaluation = evaluation;
    }
}

export class ProjectLimits implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ProjectLimitsFields>;

    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32, depth: uint32, work: uint32,
        instances: uint32, evaluation: EvaluationLimits) {
        this.slot = protect("ProjectLimits", new ProjectLimitsFields(modules, bytes, nodes, diagnostics,
            depth, work, instances, evaluation));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static present(value: ProjectLimits): boolean {
        return present(value, "ProjectLimits") && attached(value, value.slot);
    }

    modules(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").modules;
    }

    bytes(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").bytes;
    }

    nodes(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").nodes;
    }

    diagnostics(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").diagnostics;
    }

    depth(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").depth;
    }

    instances(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").instances;
    }

    evaluation(): EvaluationLimits { return inspect(this, this.slot, "ProjectLimits").evaluation; }

    work(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").work;
    }
}

export class UnitSource {
    private readonly identity: ModuleId;
    private readonly name: ModuleKey;
    private readonly path: string;
    private readonly display: string;
    private readonly content: SourceText;
    private readonly contracts: List<ExternalRules> | null;

    constructor(id: ModuleId, key: ModuleKey, logicalPath: string, diagnosticPath: string, text: SourceText,
        contracts: owned<List<ExternalRules> | null>) {
        this.identity = id;
        this.name = key;
        this.path = logicalPath;
        this.display = diagnosticPath;
        this.content = text;
        this.contracts = move(contracts);
    }

    id(): ModuleId {
        return this.identity;
    }

    key(): ModuleKey {
        return this.name;
    }

    logicalPath(): string {
        return this.path;
    }

    diagnosticPath(): string {
        return this.display;
    }

    externalCount(): uint32 { return this.contracts === null ? 0 : rowCount(this.contracts); }

    external(slot: owned<uint32>): borrow<ExternalRules> {
        if (this.contracts === null) invalidRange("Missing binding package");
        return rowAt(this.contracts, slot);
    }

    text(): SourceText {
        return this.content;
    }
}
