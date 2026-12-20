import type { ModuleKey, ProjectLimits } from "../model/project.js";
import type { InputBytes, InputList } from "../platform/input.js";

export class SourceInput {
    readonly #key: ModuleKey;
    readonly #logical: string;
    readonly #diagnostic: string;
    readonly #bytes: InputBytes;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: InputBytes) {
        this.#key = key;
        this.#logical = logicalPath;
        this.#diagnostic = diagnosticPath;
        this.#bytes = utf8;
    }

    static present(value: SourceInput): boolean {
        return typeof value === "object" && value !== null && #key in value;
    }

    key(): ModuleKey { return this.#key; }
    logicalPath(): string { return this.#logical; }
    diagnosticPath(): string { return this.#diagnostic; }
    utf8(): InputBytes { return this.#bytes; }
}

export class SourceProject {
    readonly #root: ModuleKey;
    readonly #inputs: InputList<SourceInput>;
    readonly #limits: ProjectLimits;

    constructor(root: ModuleKey, inputs: InputList<SourceInput>, limits: ProjectLimits) {
        this.#root = root;
        this.#inputs = inputs;
        this.#limits = limits;
    }

    static present(value: SourceProject): boolean {
        return typeof value === "object" && value !== null && #root in value;
    }

    root(): ModuleKey { return this.#root; }
    inputs(): InputList<SourceInput> { return this.#inputs; }
    limits(): ProjectLimits { return this.#limits; }
}
