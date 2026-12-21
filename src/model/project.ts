import type { ExternalRules } from "./external.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import { invalidRange, type borrow, type ImplicitlyCopyable, type int32, type owned, type uint32 } from "../platform/core.js";
import { compareText, type SourceText, validLabel } from "../platform/text.js";
import type { ModuleId } from "./ids.js";

// The seed can receive malformed inputs even at a typed project boundary.
export function validFlag(value: boolean): boolean {
    return value === true || value === false;
}

export class ModuleKey implements ImplicitlyCopyable {
    readonly #package: string;
    readonly #module: string;

    constructor(packageInstance: string, module: string) {
        this.#package = packageInstance;
        this.#module = module;
    }

    static valid(value: ModuleKey): boolean {
        return typeof value === "object" && value !== null && #package in value
            && validLabel(value.#package) && validLabel(value.#module);
    }

    packageInstance(): string {
        return this.#package;
    }

    module(): string {
        return this.#module;
    }

    compare(other: ModuleKey): int32 {
        const order = compareText(this.#package, other.#package);
        return order === 0 ? compareText(this.#module, other.#module) : order;
    }
}

export class EvaluationLimits implements ImplicitlyCopyable {
    readonly #steps: uint32;
    readonly #frames: uint32;
    readonly #bytes: uint32;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.#steps = steps;
        this.#frames = frames;
        this.#bytes = bytes;
    }

    static present(value: EvaluationLimits): boolean {
        return typeof value === "object" && value !== null && #steps in value;
    }

    steps(): uint32 { return this.#steps; }
    frames(): uint32 { return this.#frames; }
    bytes(): uint32 { return this.#bytes; }
}

export class ProjectLimits implements ImplicitlyCopyable {
    readonly #modules: uint32;
    readonly #bytes: uint32;
    readonly #nodes: uint32;
    readonly #diagnostics: uint32;
    readonly #depth: uint32;
    readonly #work: uint32;
    readonly #instances: uint32;
    readonly #evaluation: EvaluationLimits;

    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32, depth: uint32, work: uint32,
        instances: uint32, evaluation: EvaluationLimits) {
        this.#modules = modules;
        this.#bytes = bytes;
        this.#nodes = nodes;
        this.#diagnostics = diagnostics;
        this.#depth = depth;
        this.#work = work;
        this.#instances = instances;
        this.#evaluation = evaluation;
    }

    static present(value: ProjectLimits): boolean {
        return typeof value === "object" && value !== null && #modules in value;
    }

    modules(): uint32 {
        return this.#modules;
    }

    bytes(): uint32 {
        return this.#bytes;
    }

    nodes(): uint32 {
        return this.#nodes;
    }

    diagnostics(): uint32 {
        return this.#diagnostics;
    }

    depth(): uint32 {
        return this.#depth;
    }

    instances(): uint32 {
        return this.#instances;
    }

    evaluation(): EvaluationLimits { return this.#evaluation; }

    work(): uint32 {
        return this.#work;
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
        this.contracts = contracts;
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
