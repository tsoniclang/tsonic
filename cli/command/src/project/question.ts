// The package and the names that the target has to describe.
import type { Package } from "../package/files";

// `folder` is that of the package that asks for the name.
export class Use {
    readonly instance: string;
    readonly folder: string;
    readonly specifier: string;
    // Exact native source in this installation, or null for an installed module.
    readonly source: string | null;
    readonly names: string[];

    constructor(
        instance: owned<string>,
        folder: owned<string>,
        specifier: owned<string>,
        source: owned<string | null>,
        names: owned<string[]>,
    ) {
        this.instance = instance;
        this.folder = folder;
        this.specifier = specifier;
        this.source = source;
        this.names = move(names);
    }
}

export class Library {
    readonly folder: string;
    readonly instance: string;

    constructor(folder: owned<string>, instance: owned<string>) {
        this.folder = folder;
        this.instance = instance;
    }
}

export class SourceType implements Copy {
    readonly instance: string;
    readonly module: string;
    readonly exported: string;

    constructor(instance: owned<string>, module: owned<string>, exported: owned<string>) {
        this.instance = instance;
        this.module = module;
        this.exported = exported;
    }
}

export class Question {
    private readonly types: borrow<Map<string, SourceType>, types>;
    // The package of the command. A library has neither main nor platform entries.
    readonly folder: string;
    readonly library: boolean;
    readonly build: boolean;
    readonly uses: Use[];
    // Every name that stands behind a point in the sources.
    readonly members: string[];
    // Installed Tsonic packages that supplied a module, in discovery order.
    readonly libraries: Library[];

    constructor(
        packages: Package[],
        build: boolean,
        types: Map<string, SourceType>,
        uses: owned<Use[]>,
        members: owned<string[]>,
    ) {
        let libraries: Library[] = [];
        for (let i: uint32 = 1; i < packages.len(); i += 1) {
            if (!packages[i].profileOpened) {
                continue;
            }
            const source: borrow<Package> = packages[i];
            libraries.push(new Library(source.folder, source.instance));
        }
        const root: borrow<Package> = packages[0];
        this.folder = root.folder;
        this.library = root.library;
        this.build = build;
        this.types = types;
        this.uses = move(uses);
        this.members = move(members);
        this.libraries = move(libraries);
    }

    sourceType(key: string): SourceType {
        if (!this.types.containsKey(key)) {
            throw new Error(`Unknown source type request ${key}`);
        }
        return this.types[key];
    }
}
