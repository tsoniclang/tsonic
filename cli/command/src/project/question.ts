// The package and the names that the target has to describe.

// `folder` is that of the package that asks for the name.
export class Use {
    readonly instance: string;
    readonly folder: string;
    readonly specifier: string;
    // Exact native source in this installation, or null for an installed module.
    readonly source: string | null;
    readonly names: string[];

    constructor(instance: string, folder: string, specifier: string, source: string | null, names: owned<string[]>) {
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

    constructor(folder: string, instance: string) {
        this.folder = folder;
        this.instance = instance;
    }
}

export class Question {
    // The package of the command. A library has neither main nor platform entries.
    readonly folder: string;
    readonly library: boolean;
    readonly uses: Use[];
    // Every name that stands behind a point in the sources.
    readonly members: string[];
    // Installed Tsonic packages that supplied a module, in discovery order.
    readonly libraries: Library[];

    constructor(
        folder: string,
        library: boolean,
        uses: owned<Use[]>,
        members: owned<string[]>,
        libraries: owned<Library[]>,
    ) {
        this.folder = folder;
        this.library = library;
        this.uses = move(uses);
        this.members = move(members);
        this.libraries = move(libraries);
    }
}
