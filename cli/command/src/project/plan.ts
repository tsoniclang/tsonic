// What is built, and where its parts are.
import { cleaned, holds, staysInside, within } from "../settings/paths";
import { Entries } from "../settings/exports";
import { Span, TextValue } from "../settings/value";

// A function for callers in the language of the platform.
export class Entry {
    // The logical module.
    readonly module: string;
    readonly at: Span;
    readonly name: string;

    constructor(module: owned<string>, at: Span, name: owned<string>) {
        this.module = module;
        this.at = at;
        this.name = name;
    }
}

// Each private import is resolved from the installed wrapper.
export class WrapperImport {
    readonly wrapper: string;
    readonly key: string;
    readonly driver: boolean;
    readonly specifier: string;
    readonly exported: string;

    constructor(
        wrapper: owned<string>,
        key: owned<string>,
        specifier: owned<string>,
        exported: owned<string>,
        driver: boolean,
    ) {
        this.wrapper = wrapper;
        this.key = key;
        this.driver = driver;
        this.specifier = specifier;
        this.exported = exported;
    }
}

class PackagePaths {
    readonly folder: string;
    readonly source: string;

    constructor(folder: owned<string>, source: owned<string>) {
        this.folder = folder;
        this.source = source;
    }
}

export class Plan implements Entries {
    readonly folder: string;
    // The folder of the sources, from the package.
    private readonly source: string;
    // The folder of the output. It need not exist yet.
    readonly output: string;
    readonly test: boolean;
    readonly build: boolean;
    styleNames: boolean;
    entries: Entry[];
    imports: WrapperImport[];
    linux: boolean | null;
    // The places of entries whose path is no module in the folder of the sources. The command refuses them.
    strays: Span[];
    private packages: Map<string, PackagePaths>;

    constructor(folder: owned<string>, source: owned<string>, output: owned<string>, test: boolean, build: boolean) {
        this.test = test;
        this.build = build;
        this.styleNames = true;
        this.folder = folder;
        this.source = source;
        this.output = output;
        this.entries = [];
        this.imports = [];
        this.linux = null;
        this.strays = [];
        this.packages = new Map<string, PackagePaths>();
    }

    // `path` is that of the file for all targets, from the package.
    entry(this: mut<Plan>, path: TextValue, name: string): void {
        const module = moduleIn(this.source, path.text);
        if (module === null) {
            this.strays.push(path.at);
        } else {
            this.entries.push(new Entry(module, path.at, name));
        }
    }

    // The selected output system. Portable targets leave this open.
    system(this: mut<Plan>, name: string): void {
        if (name !== "linux" && name !== "macos") {
            throw new Error("Expected linux or macos");
        }
        const linux = name === "linux";
        if (this.linux !== null && this.linux !== linux) {
            throw new Error("Multiple target systems");
        }
        this.linux = linux;
    }

    driver(this: mut<Plan>, wrapper: string, slot: string, specifier: string, exported: string): void {
        this.imports.push(new WrapperImport(wrapper, slot, specifier, exported, true));
    }

    sourceType(this: mut<Plan>, wrapper: string, key: string, specifier: string, exported: string): void {
        this.imports.push(new WrapperImport(wrapper, key, specifier, exported, false));
    }

    packagePaths(this: mut<Plan>, instance: string, folder: string, source: string): void {
        this.packages.set(instance, new PackagePaths(folder, source));
    }

    private paths(instance: string): borrow<PackagePaths, this> {
        if (!this.packages.containsKey(instance)) {
            throw new Error(`Unknown package instance ${instance}`);
        }
        return this.packages[instance];
    }

    packageFolder(instance: string): string {
        return this.paths(instance).folder;
    }
    sourceFolder(instance: string): borrow<string, this> {
        return this.paths(instance).source;
    }
}

function moduleIn(source: string, path: string): string | null {
    const clean = cleaned(path);
    return staysInside(path) && clean !== source && holds(source, clean) && clean.endsWith(".ts")
        ? within(source, clean)
        : null;
}
