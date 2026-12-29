// The packages of an environment of pixi: from a name such as `acme.text` to a package on the disk, versions, and dependencies.
// Not here: what a package contains (`document`).
// Design: LLD 06 section 2.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { jsonOf } from "@command/package/metadata";

const own = ".pixi/envs/default";
export class MojoPackage {
    readonly name: string;
    // The folder with `__init__.mojo`, or the file `name.mojoc`.
    readonly path: string;

    constructor(name: string, path: string) {
        this.name = name;
        this.path = path;
    }
}

// `acme` for `acme.text`.
export function packageName(specifier: string): string {
    return specifier.split(".")[0];
}

// The first folder that has the package wins, as for `mojo build`.
export function find(specifier: string, folders: string[]): MojoPackage | null {
    const name = packageName(specifier);
    for (const folder of folders) {
        const path = join(folder, name);
        if (existsSync(join(path, "__init__.mojo"))) {
            return new MojoPackage(name, path);
        }
        if (existsSync(`${path}.mojoc`)) {
            return new MojoPackage(name, `${path}.mojoc`);
        }
    }
    return null;
}

// Every native package in the project uses the same Pixi environment.
export class Installation {
    private readonly versions: Map<string, string>;

    constructor(folder: string, inputs: mut<string[]>) {
        let versions = new Map<string, string>();
        const records = join(folder, own, "conda-meta");
        if (existsSync(records)) {
            for (const file of readdirSync(records)) {
                if (!file.endsWith(".json")) {
                    continue;
                }
                const path = join(records, file);
                inputs.push(path);
                const row = jsonOf(readFileSync(path, "utf8"));
                versions.set(row.text("name"), row.text("version"));
            }
        }
        this.versions = move(versions);
    }

    version(name: string): string {
        return this.versions.get(name) ?? "";
    }
}
