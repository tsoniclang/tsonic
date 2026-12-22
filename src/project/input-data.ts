import { attachRecord, attachedRecord, present, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { move, type borrow, type owned } from "../platform/core.js";
import type { ExternalModule } from "./contracts.js";
import type { ProjectLimits } from "../source/limits.js";
import type { ModuleKey } from "../source/project.js";
import { type InputBytes, type InputList, singleInput } from "../platform/input.js";

class SourceInputFields {
    readonly key: ModuleKey;
    readonly logical: string;
    readonly diagnostic: string;
    readonly bytes: InputBytes;
    readonly external: ExternalModule | null;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: owned<InputBytes>,
        external: owned<ExternalModule | null>) {
        this.key = key;
        this.logical = logicalPath;
        this.diagnostic = diagnosticPath;
        this.bytes = move(utf8);
        this.external = move(external);
    }
}

export class SourceInput {
    private readonly slot: PrivateRecord<SourceInputFields>;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: owned<InputBytes>,
        external: owned<ExternalModule | null>) {
        this.slot = storeRecord("SourceInput", new SourceInputFields(key, logicalPath, diagnosticPath,
            move(utf8), move(external)));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static present(value: SourceInput): boolean {
        return present(value, "SourceInput") && attachedRecord(value, value.slot);
    }

    key(): ModuleKey { return readRecord(this, this.slot, "SourceInput").key; }
    logicalPath(): string { return readRecord(this, this.slot, "SourceInput").logical; }
    diagnosticPath(): string { return readRecord(this, this.slot, "SourceInput").diagnostic; }
    external(): borrow<ExternalModule | null> { return readRecord(this, this.slot, "SourceInput").external; }
    utf8(): borrow<InputBytes> { return readRecord(this, this.slot, "SourceInput").bytes; }
}

class ProjectRootFields {
    readonly application: boolean;
    readonly keys: InputList<ModuleKey>;

    constructor(application: boolean, keys: owned<InputList<ModuleKey>>) {
        this.application = application;
        this.keys = move(keys);
    }
}

export class ProjectRoot {
    private readonly slot: PrivateRecord<ProjectRootFields>;

    private constructor(application: boolean, keys: owned<InputList<ModuleKey>>) {
        this.slot = storeRecord("ProjectRoot", new ProjectRootFields(application, move(keys)));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static application(entry: ModuleKey): ProjectRoot {
        return new ProjectRoot(true, singleInput(entry));
    }

    static library(exports: owned<InputList<ModuleKey>>): ProjectRoot {
        return new ProjectRoot(false, move(exports));
    }

    static present(value: ProjectRoot): boolean {
        return present(value, "ProjectRoot") && attachedRecord(value, value.slot);
    }

    isApplication(): boolean { return readRecord(this, this.slot, "ProjectRoot").application; }
    keys(): borrow<InputList<ModuleKey>> { return readRecord(this, this.slot, "ProjectRoot").keys; }
}

class ModuleMappingFields {
    readonly owner: string;
    readonly specifier: string;
    readonly destination: ModuleKey;

    constructor(packageInstance: string, specifier: string, destination: ModuleKey) {
        this.owner = packageInstance;
        this.specifier = specifier;
        this.destination = destination;
    }
}

export class ModuleMapping {
    private readonly slot: PrivateRecord<ModuleMappingFields>;

    constructor(packageInstance: string, specifier: string, destination: ModuleKey) {
        this.slot = storeRecord("ModuleMapping", new ModuleMappingFields(packageInstance, specifier,
            destination));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static present(value: ModuleMapping): boolean {
        return present(value, "ModuleMapping") && attachedRecord(value, value.slot);
    }

    packageInstance(): string { return readRecord(this, this.slot, "ModuleMapping").owner; }
    specifier(): string { return readRecord(this, this.slot, "ModuleMapping").specifier; }
    destination(): ModuleKey { return readRecord(this, this.slot, "ModuleMapping").destination; }
}

class SourceProjectFields {
    readonly root: ProjectRoot;
    readonly inputs: InputList<SourceInput>;
    readonly mappings: InputList<ModuleMapping>;
    readonly prelude: boolean;
    readonly limits: ProjectLimits;

    constructor(root: owned<ProjectRoot>, inputs: owned<InputList<SourceInput>>, mappings: owned<InputList<ModuleMapping>>,
        limits: ProjectLimits, prelude: boolean) {
        this.root = move(root);
        this.inputs = move(inputs);
        this.mappings = move(mappings);
        this.limits = limits;
        this.prelude = prelude;
    }
}

export class SourceProject {
    private readonly slot: PrivateRecord<SourceProjectFields>;

    constructor(root: owned<ProjectRoot>, inputs: owned<InputList<SourceInput>>, mappings: owned<InputList<ModuleMapping>>,
        limits: ProjectLimits, prelude: boolean) {
        this.slot = storeRecord("SourceProject", new SourceProjectFields(move(root), move(inputs),
            move(mappings), limits, prelude));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static present(value: SourceProject): boolean {
        return present(value, "SourceProject") && attachedRecord(value, value.slot);
    }

    root(): borrow<ProjectRoot> { return readRecord(this, this.slot, "SourceProject").root; }
    inputs(): borrow<InputList<SourceInput>> { return readRecord(this, this.slot, "SourceProject").inputs; }
    mappings(): borrow<InputList<ModuleMapping>> { return readRecord(this, this.slot, "SourceProject").mappings; }
    prelude(): boolean { return readRecord(this, this.slot, "SourceProject").prelude; }
    limits(): ProjectLimits { return readRecord(this, this.slot, "SourceProject").limits; }
}
