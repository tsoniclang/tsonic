// The Tsonic libraries of each package, and what a name means there.
import { join as joinPath } from "node:path";
import { Findings } from "../output/finding";
import { between } from "../settings/paths";
import { noFields, readSettings, settingsName } from "../settings/package";
import type { Target } from "../target";
import { Located, Package, checkInternal, locate } from "./files";
import { Sources, isFile } from "./sources";

// A module in a package. `owner` is the position of the package.
export class Meant {
    readonly owner: uint32;
    readonly module: string;
    readonly file: Located;

    constructor(owner: uint32, module: owned<string>, file: owned<Located>) {
        this.owner = owner;
        this.module = module;
        this.file = move(file);
    }
}

// Why a name means no module. `several`: more than one library covers it.
export class NoMeaning {
    readonly reason: string;
    readonly several: boolean;
    readonly absent: boolean;

    constructor(reason: owned<string>, several: boolean, absent: boolean) {
        this.absent = absent;
        this.reason = reason;
        this.several = several;
    }
}

export type Meaning = Meant | NoMeaning;

export class Libraries {
    packages: Package[];
    // The folders of all installed packages, also of those that are no library of Tsonic.
    folders: string[];
    private places: Map<string, uint32>;
    // The direct libraries of a package, read when it asks for its first name.
    private direct: Map<string, uint32[]>;

    constructor(application: owned<Package>) {
        this.places = new Map<string, uint32>();
        this.places.set(application.instance, 0);
        this.packages = [];
        this.folders = [];
        this.packages.push(move(application));
        this.direct = new Map<string, uint32[]>();
    }

    position(instance: string): uint32 | null {
        return this.places.get(instance);
    }

    // What a name means for a package. `null` if no library covers it, so that it belongs to the target.
    find<T extends Target>(
        this: mut<Libraries>,
        asks: uint32,
        specifier: string,
        target: T,
        findings: mut<Findings>,
    ): Meaning | null {
        const folder: borrow<string> = this.packages[asks].folder;
        const application = !this.packages[asks].installed;
        return this.fromFolder(folder, application, specifier, target, findings);
    }

    // A backend wrapper has installed dependencies but is not itself a source library.
    fromFolder<T extends Target>(
        this: mut<Libraries>,
        folder: string,
        application: boolean,
        specifier: string,
        target: T,
        findings: mut<Findings>,
    ): Meaning | null {
        // Keep development dependencies local to requests from the project.
        const key = application ? "project" : folder;
        if (!this.direct.containsKey(key)) {
            const found = this.read(folder, application, target, findings);
            this.direct.set(key, move(found));
        }
        return this.resolve(key, specifier, target.name());
    }

    // A single provider per target, from the same direct dependencies as ordinary resolution.
    offers(asks: uint32, specifier: string): string[] {
        const key = this.packages[asks].installed ? this.packages[asks].folder : "project";
        let names: string[] = [];
        let seen = new Set<string>();
        for (const position of this.direct[key]) {
            const library: borrow<Package> = this.packages[position];
            for (const name of library.settings.targets.names) {
                if (seen.insert(name)) {
                    const answer = this.resolve(key, specifier, name);
                    if (answer !== null && is<Meant>(answer)) {
                        names.push(name);
                    }
                }
            }
        }
        return move(names);
    }

    private resolve(key: string, specifier: string, selected: string): Meaning | null {
        // The owner is decided first, whatever modules it has.
        let owners: string[] = [];
        let other: string | null = null;
        let owner: uint32 = 0;
        let module = "";
        for (const position of this.direct[key]) {
            const library: borrow<Package> = this.packages[position];
            const name = library.settings.uses.name;
            const meant = name === null ? null : covered(name, specifier);
            if (meant === null) {
                continue;
            }
            if (!library.settings.isFor(selected)) {
                if (other === null) {
                    other = library.instance;
                }
                continue;
            }
            owners.push(library.instance);
            owner = position;
            module = meant;
        }
        if (owners.len() === 0) {
            if (other === null) {
                return null;
            }
            return new NoMeaning(`The library ${other} is not made for ${selected}.`, false, true);
        }
        if (owners.len() > 1) {
            return new NoMeaning(`Several installed libraries have this name: ${owners.join(", ")}.`, true, false);
        }
        const library: borrow<Package> = this.packages[owner];
        const reason = refusal(library, specifier, module);
        if (reason !== null) {
            return new NoMeaning(reason, false, false);
        }
        const file = locate(library, module, selected);
        if (file === null) {
            return new NoMeaning(`The library ${library.instance} has no module ${module}.`, false, true);
        }
        return new Meant(owner, module, move(file));
    }

    private read<T extends Target>(
        this: mut<Libraries>,
        folder: string,
        application: boolean,
        target: T,
        findings: mut<Findings>,
    ): uint32[] {
        let found: uint32[] = [];
        for (const row of target.installed(folder, application)) {
            for (const path of row.paths) {
                this.folders.push(path);
            }
            this.folders.push(row.folder);
            // A dependency can lead back to the library under check.
            // The target has already resolved its installation links.
            if (this.packages[0].library && row.folder === this.packages[0].folder) {
                found.push(0);
                continue;
            }
            const known = this.places.get(row.instance);
            if (known !== null) {
                found.push(known);
                continue;
            }
            const library = libraryIn(row.instance, row.folder, target.name(), findings);
            if (library === null) {
                continue;
            }
            const position = this.packages.len();
            this.places.set(row.instance, position);
            this.packages.push(move(library));
            found.push(position);
        }
        return move(found);
    }
}

// The package in a folder, or `null` if it is no library of Tsonic.
export function libraryIn(instance: string, folder: string, target: string, findings: mut<Findings>): Package | null {
    const path = joinPath(folder, settingsName);
    if (!isFile(path)) {
        return null;
    }
    let sources = new Sources();
    const file = sources.text(path, findings);
    if (file === null) {
        return null;
    }
    let own = noFields();
    const settings = readSettings(move(file), target, own, findings);
    if (settings === null) {
        return null;
    }
    if (settings.uses.name === null) {
        findings.at(settings.file, "SET03", settings.targets.at, "A library needs the field name.");
    }
    const library = new Package(instance, folder, true, true, move(settings));
    checkInternal(library, findings);
    return move(library);
}

// The module that a name means in a library, or `null` if the library does not cover it.
function covered(name: string, specifier: string): string | null {
    if (specifier === name) {
        return name.endsWith(":") ? ".ts" : "index.ts";
    }
    const rest = between(specifier, name.endsWith(":") ? name : `${name}/`, "");
    return rest === null ? null : `${rest}.ts`;
}

function refusal(library: Package, specifier: string, module: string): string | null {
    for (const part of module.split("/")) {
        if (part === ".ts" || part.isEmpty() || part === "." || part === ".." || part === "..ts" || part === "...ts") {
            return `The library ${library.instance} has no module with such a name.`;
        }
    }
    if (library.settings.uses.keeps(module)) {
        return `Only the library ${library.instance} itself can import ${specifier}.`;
    }
    return null;
}
