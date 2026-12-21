import type { ExternalModule } from "./contracts.js";
import type { ModuleKey, ProjectLimits } from "../model/project.js";
import { type InputBytes, type InputList, singleInput } from "../platform/input.js";

export class SourceInput {
    readonly #key: ModuleKey;
    readonly #logical: string;
    readonly #diagnostic: string;
    readonly #bytes: InputBytes;
    readonly #external: ExternalModule | null;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: InputBytes,
        external: ExternalModule | null = null) {
        this.#key = key;
        this.#logical = logicalPath;
        this.#diagnostic = diagnosticPath;
        this.#bytes = utf8;
        this.#external = external;
    }

    static present(value: SourceInput): boolean {
        return typeof value === "object" && value !== null && #key in value;
    }

    key(): ModuleKey { return this.#key; }
    logicalPath(): string { return this.#logical; }
    diagnosticPath(): string { return this.#diagnostic; }
    external(): ExternalModule | null { return this.#external; }
    utf8(): InputBytes { return this.#bytes; }
}

export class ProjectRoot {
    readonly #kind: "Application" | "Library";
    readonly #keys: InputList<ModuleKey>;

    private constructor(kind: "Application" | "Library", keys: InputList<ModuleKey>) {
        this.#kind = kind;
        this.#keys = keys;
    }

    static application(entry: ModuleKey): ProjectRoot {
        return new ProjectRoot("Application", singleInput(entry));
    }

    static library(exports: InputList<ModuleKey>): ProjectRoot {
        return new ProjectRoot("Library", exports);
    }

    static present(value: ProjectRoot): boolean {
        return typeof value === "object" && value !== null && #kind in value
            && (value.#kind === "Application" || value.#kind === "Library");
    }

    isApplication(): boolean { return this.#kind === "Application"; }
    keys(): InputList<ModuleKey> { return this.#keys; }
}

export class ModuleMapping {
    readonly #owner: string;
    readonly #specifier: string;
    readonly #destination: ModuleKey;

    constructor(packageInstance: string, specifier: string, destination: ModuleKey) {
        this.#owner = packageInstance;
        this.#specifier = specifier;
        this.#destination = destination;
    }

    static present(value: ModuleMapping): boolean {
        return typeof value === "object" && value !== null && #owner in value;
    }

    packageInstance(): string { return this.#owner; }
    specifier(): string { return this.#specifier; }
    destination(): ModuleKey { return this.#destination; }
}

export class SourceProject {
    readonly #root: ProjectRoot;
    readonly #inputs: InputList<SourceInput>;
    readonly #mappings: InputList<ModuleMapping>;
    readonly #prelude: boolean;
    readonly #limits: ProjectLimits;

    constructor(root: ProjectRoot, inputs: InputList<SourceInput>, mappings: InputList<ModuleMapping>, limits: ProjectLimits,
        prelude: boolean = true) {
        this.#root = root;
        this.#inputs = inputs;
        this.#mappings = mappings;
        this.#limits = limits;
        this.#prelude = prelude;
    }

    static present(value: SourceProject): boolean {
        return typeof value === "object" && value !== null && #root in value;
    }

    root(): ProjectRoot { return this.#root; }
    inputs(): InputList<SourceInput> { return this.#inputs; }
    mappings(): InputList<ModuleMapping> { return this.#mappings; }
    prelude(): boolean { return this.#prelude; }
    limits(): ProjectLimits { return this.#limits; }
}
