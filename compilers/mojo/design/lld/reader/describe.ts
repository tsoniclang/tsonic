import { design } from "../design.js";
import { Bindings } from "./bindings";
import { ConditionEvidence } from "./conditions";
import { DocFunction, DocModule, Documents } from "./document";
import { Installation } from "./find";
import { HandleLink, NativeLink } from "./links";
import { Overload } from "./overloads";
import { SourceHandle } from "./structures";

export class DescribedFunction {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly fails: boolean;
    readonly changes: boolean[];
    readonly condition: ConditionEvidence;
    readonly anyThread: boolean;
    readonly resultKind: boolean;
    readonly fromReceiver: boolean;
    boundary: string;

    constructor(home: string, row: DocFunction, overload: Overload, version: string, method: boolean) {
        design();
    }
}

export class DescribedOmission {
    readonly id: string;
    readonly name: string;
    readonly reason: string;
    readonly apart: uint32 | null;

    constructor(id: string, name: string, reason: string, apart: uint32 | null) {
        design();
    }
}

export class DescribedHandle {
    readonly link: HandleLink;
    source: SourceHandle | null;
    readonly name: string;
    methods: DescribedFunction[];
    omissions: DescribedOmission[];

    constructor(link: HandleLink) {
        design();
    }
}

export class DescribedModule {
    readonly instance: string;
    readonly module: string;
    readonly specifier: string;
    readonly identity: PackageIdentity;
    first: Map<string, string>;
    passed: Map<string, string>;
    handles: Map<string, DescribedHandle>;
    functions: DescribedFunction[];
    bindings: Bindings;
    addresses: boolean;
    omissions: DescribedOmission[];

    constructor(instance: string, module: string, identity: PackageIdentity, source: string) {
        design();
    }
}

export class NotFound implements Copy {
    readonly reason: string;
    readonly missingStandard: boolean;

    constructor(reason: string, missingStandard: boolean) {
        design();
    }
}

export class PackageIdentity implements Copy {
    readonly name: string;
    readonly version: string;
    readonly content: string;

    constructor(name: string, version: string, content: string) {
        design();
    }
}

export class SourceRoot implements Copy {
    readonly path: string;
    readonly name: string;

    constructor(path: string, number: uint32) {
        design();
    }
}

export class Reader {
    documents: Map<string, DocModule>;
    roots: Map<string, SourceRoot>;
    inputs: string[];
    links: NativeLink[];
    handles: HandleLink[];
    packages: PackageIdentity[];

    constructor() {
        design();
    }
}

export class Descriptions {
    readonly installation: Installation;
    modules: Map<string, DescribedModule>;

    constructor(folder: string, inputs: mut<string[]>, supplied: owned<Documents>) {
        design();
    }

    finish(this: mut<Descriptions>, reader: mut<Reader>): void {
        design();
    }

    read(this: mut<Descriptions>, specifier: string, names: string[], reader: mut<Reader>): string | NotFound {
        design();
    }

    source(
        this: mut<Descriptions>,
        owner: string,
        specifier: string,
        path: string,
        names: string[],
        reader: mut<Reader>,
    ): string | NotFound {
        design();
    }
}
