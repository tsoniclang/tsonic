import { appendRow, createList, type List, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "./options.js";

export function selectName(program: Program, options: mut<CSharpOptions>, module: string, name: string): Refusal | null {
    let found: Id<Entry> | null = null;
    for (let i: uint32 = 0; i < program.rows.entries.count(); i += 1) {
        const id = new Id<Entry>(i);
        const row = program.rows.entries.at(id);
        const root = program.rows.modules.at(row.root);
        if (root.packageInstance !== "project" || root.name !== module || row.name !== name) continue;
        if (found !== null) {
            if (program.rows.entries.at(found).instance.same(row.instance)) continue;
            return new Refusal("CSHARP_EXPORT", `More than one concrete entry for ${module} ${name}.`, null);
        }
        found = id;
    }
    if (found === null) return new Refusal("CSHARP_EXPORT", `No concrete entry for ${module} ${name}.`, null);
    options.entries.append(found);
    return null;
}

export function selectExports(program: Program, options: CSharpOptions): List<Entry> | Refusal {
    const main = program.main;
    let rows = createList<Entry>();
    if (main !== null) {
        if (options.entries.count() !== 0) return new Refusal("CSHARP_EXPORT", "An application exports only main.", null);
        const instance = program.rows.instances.at(main);
        appendRow(rows, new Entry(instance.module, instance.name, main));
        return move(rows);
    }
    let seen = new Set<string>();
    for (let i: uint32 = 0; i < options.entries.count(); i += 1) {
        const id = options.entries.at(i);
        if (id.position >= program.rows.entries.count()) return new Refusal("CSHARP_EXPORT", "Entry outside this program.", null);
        const row = program.rows.entries.at(id);
        if (!options.internalOnly && !seen.add(`${row.root.position}:${row.name}`)) return new Refusal("CSHARP_EXPORT", `Duplicate export ${row.name}.`, null);
        appendRow(rows, row);
    }
    if (rowCount(rows) === 0) return new Refusal("CSHARP_EXPORT", "A library requires at least one entry.", null);
    return move(rows);
}
