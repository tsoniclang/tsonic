import type { borrow, owned } from "../platform/core.js";
import type { ExternalModule } from "./contracts.js";
import type { ModuleKey, ProjectLimits } from "../model/project.js";
import { type InputBytes, type InputList, singleInput } from "../platform/input.js";

export class SourceInput {
    readonly #key: ModuleKey;
    readonly #logical: string;
    readonly #diagnostic: string;
    readonly #bytes: InputBytes;
    readonly #external: ExternalModule | null;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: owned<InputBytes>,
        external: owned<ExternalModule | null> = null) {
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
    external(): borrow<ExternalModule | null> { return this.#external; }
    utf8(): borrow<InputBytes> { return this.#bytes; }
}

export class ProjectRoot {
    readonly #application: boolean;
    readonly #keys: InputList<ModuleKey>;

    private constructor(application: boolean, keys: owned<InputList<ModuleKey>>) {
        this.#application = application;
        this.#keys = keys;
    }

    static application(entry: ModuleKey): ProjectRoot {
        return new ProjectRoot(true, singleInput(entry));
    }

    static library(exports: owned<InputList<ModuleKey>>): ProjectRoot {
        return new ProjectRoot(false, exports);
    }

    static present(value: ProjectRoot): boolean {
        return typeof value === "object" && value !== null && #application in value;
    }

    isApplication(): boolean { return this.#application; }
    keys(): borrow<InputList<ModuleKey>> { return this.#keys; }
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

    constructor(root: owned<ProjectRoot>, inputs: owned<InputList<SourceInput>>, mappings: owned<InputList<ModuleMapping>>,
        limits: ProjectLimits, prelude: boolean = true) {
        this.#root = root;
        this.#inputs = inputs;
        this.#mappings = mappings;
        this.#limits = limits;
        this.#prelude = prelude;
    }

    static present(value: SourceProject): boolean {
        return typeof value === "object" && value !== null && #root in value;
    }

    root(): borrow<ProjectRoot> { return this.#root; }
    inputs(): borrow<InputList<SourceInput>> { return this.#inputs; }
    mappings(): borrow<InputList<ModuleMapping>> { return this.#mappings; }
    prelude(): boolean { return this.#prelude; }
    limits(): ProjectLimits { return this.#limits; }
}
