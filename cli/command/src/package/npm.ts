// The direct npm dependencies of the requesting package on every target.
// Design: part 13 section 6.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { cwd } from "node:process";
import { Installed } from "../target";
import { jsonOf, ObjectValue } from "./metadata";

// The settings that `new` writes import from this package.
export const commonPackage = "@tsonic/common";

export function installCommand(name: string): string {
    return `npm install ${name}`;
}

const groups: string[4] = ["dependencies", "optionalDependencies", "peerDependencies", "devDependencies"];

// Whether package.json in this folder names the package, installed or not.
export function dependsOn(folder: string, name: string): boolean {
    const path = join(folder, "package.json");
    if (!existsSync(path)) {
        return false;
    }
    const file = jsonOf(readFileSync(path, "utf8"));
    for (const group of groups) {
        const rows: borrow<ObjectValue | null> = file.object(group);
        if (rows === null) {
            continue;
        }
        for (const key of rows.names()) {
            if (key === name) {
                return true;
            }
        }
    }
    return false;
}

export function installedAt(name: string, folder: string): string | null {
    let at = folder;
    while (true) {
        const path = join(at, "node_modules", name);
        if (existsSync(path)) {
            return path;
        }
        const parent = dirname(at);
        if (parent === at) {
            return null;
        }
        at = parent;
    }
}

function dependencies(
    found: mut<Map<string, uint32>>,
    rows: mut<Installed[]>,
    group: ObjectValue | null,
    folder: string,
    application: string,
): void {
    if (group === null) {
        return;
    }
    for (const name of group.names()) {
        const path = installedAt(name, folder);
        if (path === null) {
            continue;
        }
        const real = realpathSync(path);
        const file = jsonOf(readFileSync(join(real, "package.json"), "utf8"));
        const place = relative(application, real).replaceAll("\\", "/");
        const key = file.text("name") + "@" + file.text("version");
        const instance = place.isEmpty() ? key : key + ":" + place;
        const known = found.get(instance);
        const position = known === null ? rows.len() : known;
        if (known === null) {
            found.set(instance, position);
            rows.push(new Installed(instance, real));
        }
        if (path !== real) {
            rows[position].paths.push(path);
        }
    }
}

export function installed(folder: string, own: boolean): Installed[] {
    const application = cwd();
    const path = join(folder, "package.json");
    if (!existsSync(path)) {
        return [];
    }
    const file = jsonOf(readFileSync(path, "utf8"));
    let result: Installed[] = [];
    let found = new Map<string, uint32>();
    dependencies(found, result, file.object("dependencies"), folder, application);
    dependencies(found, result, file.object("optionalDependencies"), folder, application);
    dependencies(found, result, file.object("peerDependencies"), folder, application);
    if (own) {
        dependencies(found, result, file.object("devDependencies"), folder, application);
    }
    return move(result);
}
