// The writer requests one symbol at a reached operation. Only the owning installation supplies its path.
import { readFileSync, realpathSync } from "node:fs";
import { join, relative } from "node:path";
import { Archive } from "../settings/package";
import { forward, staysInside } from "../settings/paths";
import { Package } from "./files";
import { Definitions, definitions } from "./objects";
import { isFile } from "./sources";

class Table {
    readonly folder: string;
    entries: Map<string, Archive>;

    constructor(owner: Package) {
        this.folder = owner.folder;
        this.entries = new Map<string, Archive>();
        for (const row of owner.settings.uses.archives) {
            this.entries.set(row.key, row.value);
        }
    }

    path(key: string, system: string): string {
        const row = this.entries.get(key);
        if (row === null) {
            throw new Error(`No archive named ${key}.`);
        }
        const path = system === "linux" ? row.linux : system === "macos" ? row.macos : null;
        if (path === null) {
            throw new Error(`The archive ${key} has no file for ${system}.`);
        }
        return join(this.folder, path);
    }
}

// Track definitions separately for each link. A later input can conflict with an earlier request.
class Selected {
    private files: Map<string, Definitions>;
    private requested: Map<string, string>;

    constructor() {
        this.files = new Map<string, Definitions>();
        this.requested = new Map<string, string>();
    }

    require(this: mut<Selected>, real: string, symbol: string, linux: boolean): void {
        if (!this.files.containsKey(real)) {
            const entries = definitions(readFileSync(real), linux);
            for (const previous of this.requested) {
                if (entries.defines(previous.key)) {
                    throw new Error(`The symbol ${previous.key} has conflicting definitions.`);
                }
            }
            this.files.set(real, move(entries));
        }
        if (!this.files[real].callable(symbol)) {
            throw new Error(`No unique external function ${symbol} in ${real}.`);
        }
        if (this.requested.containsKey(symbol) && this.requested[symbol] === real) {
            return;
        }
        for (const file of this.files) {
            if (file.key !== real && file.value.defines(symbol)) {
                throw new Error(`The symbol ${symbol} has conflicting definitions.`);
            }
        }
        this.requested.set(symbol, real);
    }
}

export class Archives {
    private tables: Map<string, Table>;
    private linux: Selected;
    private macos: Selected;

    constructor() {
        this.tables = new Map<string, Table>();
        this.linux = new Selected();
        this.macos = new Selected();
    }

    register(this: mut<Archives>, owner: Package): void {
        if (owner.settings.uses.archives.len() !== 0) {
            this.tables.set(owner.instance, new Table(owner));
        }
    }

    resolve(
        this: mut<Archives>,
        instance: string,
        key: string,
        system: string,
        symbol: string,
        used: mut<Set<string>>,
    ): string {
        if (!this.tables.containsKey(instance)) {
            throw new Error(`The package ${instance} has no archive table.`);
        }
        const path = this.tables[instance].path(key, system);
        if (!isFile(path)) {
            throw new Error(`Missing archive ${path}.`);
        }
        const real = realpathSync(path);
        const folder = realpathSync(this.tables[instance].folder);
        if (!staysInside(forward(relative(folder, real)))) {
            throw new Error(`The archive ${path} leaves its package.`);
        }
        used.insert(path);
        used.insert(real);
        if (system === "linux") {
            this.linux.require(real, symbol, true);
        } else {
            this.macos.require(real, symbol, false);
        }
        return real;
    }
}
