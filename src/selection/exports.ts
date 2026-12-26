import { appendRow, createList, type List } from "@platform/list";
import { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal, unsupported } from "@program/targets/refusal";
import type { CSharpOptions } from "./options.js";

export function selectExports(program: Program, options: CSharpOptions): List<Entry> | Refusal {
    const main = program.main;
    if (main === null) return unsupported("CSHARP", "library exports", null);
    if (options.entries.count() !== 0) return new Refusal("CSHARP_EXPORT", "An application exports only main.", null);
    const instance = program.rows.instances.at(main);
    let rows = createList<Entry>();
    appendRow(rows, new Entry(instance.module, instance.name, main));
    return move(rows);
}
