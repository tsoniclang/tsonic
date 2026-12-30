// Where the inspected native packages of a project are kept.
// Design: Shared HLD, writers.md, "Reusing native inspection documents".
import { RmOptions, existsSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { dirname, join as joinPath } from "node:path";
import { commonPackage, installedAt } from "../package/npm";

/** The place of one entry. An older entry of the same place is replaced. */
export class Place {
    readonly target: string;
    readonly name: string;
    readonly version: string;
    /** The digest of the source, the features and the platform of the package. */
    readonly variant: string;

    constructor(target: string, name: string, version: string, variant: string) {
        this.target = target;
        this.name = name;
        this.version = version;
        this.variant = variant;
    }

    /** True if every part can be the name of a file. */
    valid(): boolean {
        const parts: string[4] = [this.target, this.name, this.version, this.variant];
        for (const part of parts) {
            if (part.isEmpty() || part.startsWith(".") || !named(part)) {
                return false;
            }
        }
        return true;
    }
}

function named(part: string): boolean {
    for (const ch of part) {
        const code = ch.code;
        const letter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
        if (!letter && !(code >= 48 && code <= 57) && code !== 43 && code !== 45 && code !== 46 && code !== 95) {
            return false;
        }
    }
    return true;
}

/** The store beside the installed packages. Null if no `node_modules` at or above the folder has the common library. */
export function storeOf(folder: string): string | null {
    const found = installedAt(commonPackage, folder);
    return found === null ? null : joinPath(realpathSync(dirname(dirname(found))), ".cache", "tsonic");
}

/** Removes the versions of a package that the current project does not use. */
export function removeUnused(folder: string, used: string[]): void {
    if (!existsSync(folder)) {
        return;
    }
    let options = new RmOptions();
    options.recursive = true;
    options.force = true;
    let unused = new Set<string>();
    for (const version of readdirSync(folder)) {
        unused.insert(version);
    }
    for (const version of used) {
        unused.remove(version);
    }
    for (const version of unused) {
        rmSync(joinPath(folder, version), options);
    }
}
