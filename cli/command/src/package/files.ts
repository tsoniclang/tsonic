// The files of the modules of a package.
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { Findings } from "../output/finding";
import { between, forward, joined, replaced } from "../settings/paths";
import { Settings } from "../settings/package";
import { isFile, isFolder } from "./sources";

const ending = ".ts";

export class Package {
    readonly instance: string;
    readonly folder: string;
    // Whether it is installed, and not the package of the command.
    readonly installed: boolean;
    // Whether only modules of Tsonic use it, so that nothing in it starts.
    readonly library: boolean;
    readonly settings: Settings;
    // Collection registers this package’s profile at its first module.
    profileOpened: boolean;

    constructor(
        instance: owned<string>,
        folder: owned<string>,
        installed: boolean,
        library: boolean,
        settings: owned<Settings>,
    ) {
        this.instance = instance;
        this.folder = folder;
        this.installed = installed;
        this.library = library;
        this.settings = move(settings);
        this.profileOpened = false;
    }

    sources(): string {
        return join(this.folder, this.settings.layout.source);
    }

    physical(path: string): string {
        return forward(relative(this.sources(), path));
    }
}

// The path of a target-specific Tsonic module without its ending.
export function patterned(pattern: string, target: string, name: string): string {
    return replaced(replaced(pattern, "{target}", target), "{path}", name);
}

export class Stand {
    readonly module: string;
    readonly target: string;

    constructor(module: owned<string>, target: owned<string>) {
        this.module = module;
        this.target = target;
    }
}

export function withoutEnding(path: string): string {
    return between(path, "", ending) ?? path;
}

// The module that the file of a target stands for, or `null` for the path of an ordinary module.
export function original(settings: Settings, path: string): Stand | null {
    if (!path.endsWith(ending)) {
        return null;
    }
    const name = withoutEnding(path);
    for (const target of settings.targets.names) {
        const parts = replaced(settings.layout.files, "{target}", target).split("{path}");
        const module = between(name, parts[0], parts[1]);
        if (module !== null) {
            return new Stand(module + ending, target);
        }
    }
    return null;
}

// The files of a module. `path` is the one in force. If that is the file of the target, `form` is the one for all targets.
export class Located {
    readonly path: string;
    readonly own: boolean;
    readonly form: string | null;

    constructor(path: owned<string>, own: boolean, form: owned<string | null>) {
        this.path = path;
        this.own = own;
        this.form = form;
    }
}

export function locate(owner: Package, module: string, target: string): Located | null {
    if (!module.endsWith(ending) || original(owner.settings, module) !== null) {
        return null;
    }
    const folder = owner.sources();
    const common = join(folder, module);
    if (declaration(common)) {
        return null;
    }
    const own = join(folder, patterned(owner.settings.layout.files, target, withoutEnding(module)) + ending);
    const present = isFile(common);
    if (!isFile(own)) {
        return present ? new Located(common, false, null) : null;
    }
    return new Located(own, true, present ? common : null);
}

// A declaration beside a JavaScript implementation belongs to its reader.
function declaration(path: string): boolean {
    const stem = between(path, "", ".d.ts");
    return stem !== null && isFile(`${stem}.js`);
}

// Each entry of `internal` has a file, for all targets or for one of them.
export function checkInternal(owner: Package, findings: mut<Findings>): void {
    const settings: borrow<Settings> = owner.settings;
    for (const row of settings.uses.internal) {
        const module = row.text + ending;
        let present = original(settings, module) === null && isFile(join(owner.sources(), module));
        for (const target of settings.targets.names) {
            if (isFile(join(owner.sources(), patterned(settings.layout.files, target, row.text)) + ending)) {
                present = true;
            }
        }
        if (!present) {
            findings.at(settings.file, "SET03", row.at, `There is no file for the module ${module}.`);
        }
    }
}

// Start at the public modules offered on this target. Private modules
// enter through ordinary imports, including re-exports.
export function modulesOf(owner: Package, target: string): string[] {
    let known = new Set<string>();
    let modules: string[] = [];
    let folders: string[] = [""];
    const written = join(owner.folder, owner.settings.layout.output);
    while (true) {
        const folder = folders.pop();
        if (folder === null) {
            return move(modules);
        }
        for (const name of readdirSync(join(owner.sources(), folder))) {
            const local = joined(folder, name);
            const path = join(owner.sources(), local);
            if (isFolder(path)) {
                if (name !== "node_modules" && !name.startsWith(".") && path !== written) {
                    folders.push(local);
                }
                continue;
            }
            if (!name.endsWith(ending) || declaration(path)) {
                continue;
            }
            const stand = original(owner.settings, local);
            if (stand !== null && stand.target !== target) {
                continue;
            }
            const module = stand === null ? local : stand.module;
            if (known.insert(module) && !owner.settings.uses.keeps(module)) {
                modules.push(module);
            }
        }
    }
}
