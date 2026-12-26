import type { Program } from "@program/rows/program";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { kindTask } from "@types/domains/domains";
import { Variable } from "../tree/routine.js";
import { Publication } from "../tree/publication.js";
import { identifier } from "./names.js";
import { transport } from "./arguments.js";

export function encoded(name: string): string {
    let parts: string[] = [];
    for (const code of name) parts.add(`_${code}`);
    return parts.join("");
}

function publication(program: Program, entry: Entry): Publication | Refusal {
    const instance = program.rows.instances.at(entry.instance);
    const at = siteOf(program, instance.origin);
    const sig = instance.signature;
    const module = program.rows.modules.at(entry.root).name;
    const owner = "Module" + encoded(module);
    if (!identifier(entry.name) || entry.name === owner || sig.receiver || !sig.content.owned()) {
        return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} has no public name or owned function result.`, at);
    }
    const waits = program.types.kind(sig.result).same(kindTask);
    const result = transport(program, waits ? program.types.argument(sig.result, 0) : sig.result);
    if (result === null) return unsupported("CSHARP", `export ${entry.name} result`, at);
    let row = new Publication(module, entry.name, owner, entry.instance.position, result);
    row.fails = instance.code.facts.fails;
    row.waits = waits;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        const field = transport(program, input.type);
        if (field === null || input.content.mutable() || (waits && input.content.read())) {
            return unsupported("CSHARP", `export ${entry.name} input ${i}`, at);
        }
        row.inputs.add(new Variable(field, input.content.read() ? "in " : "", 0));
    }
    return move(row);
}

export function publications(program: Program, entries: List<Entry>): Publication[] | Refusal {
    let rows: Publication[] = [];
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const row = publication(program, rowAt(entries, i));
        if (is<Refusal>(row)) return row;
        rows.add(move(row));
    }
    return move(rows);
}
