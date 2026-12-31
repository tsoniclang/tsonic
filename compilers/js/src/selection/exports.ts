import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { Error, type mut, type uint32 } from "@platform/core";
import { codeExport } from "./diagnostic.js";

// The names that each module exports.
export class ExportedNames {
    private words: TextIndex;
    private taken: PairIndex;

    constructor() {
        this.words = new TextIndex(0xffff_fff0);
        this.taken = new PairIndex();
    }

    has(module: ModuleId, name: string): boolean {
        const word = this.words.lookup(name);
        return word !== null && this.taken.lookup(module.position, word) !== null;
    }

    // False if the module exports something else under this name.
    take(this: mut<ExportedNames>, module: ModuleId, name: string): boolean {
        const word = this.words.intern(name);
        if (word === null) {
            throw new Error("Too many exported names");
        }
        return this.taken.insert(module.position, word, 0) === null;
    }
}

// The promise of a dynamic import would call an export with this name.
export function callable(name: string): boolean {
    return name === "then";
}

export function checkExportNames(program: Program, entries: List<Entry>): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const row = rowAt(entries, i);
        if (callable(row.name)) {
            return new Refusal(
                codeExport,
                "Export then under a different name for safe dynamic import",
                siteOf(program, row.origin),
            );
        }
    }
    return null;
}
