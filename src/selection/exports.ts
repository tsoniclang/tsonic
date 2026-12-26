import { appendRow, createList, type List } from "@platform/list";
import { is, move, type mut, type uint32 } from "@platform/core";
import { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { concat } from "../platform/format.js";
import type { RustOptions } from "./options.js";
import { TakenNames } from "./taken.js";

function refuse(message: string): Refusal { return new Refusal("RUST_EXPORT", message, null); }

function add(program: Program, rows: mut<List<Entry>>, names: mut<TakenNames>, row: Entry): Refusal | null {
    const instance = program.rows.instances.at(row.instance);
    if (!instance.signature.content.owned()) {
        return unsupported("RUST", "borrowed result of a public entry", siteOf(program, instance.origin));
    }
    if (!names.take(row.root.position, row.name)) {
        const origin = program.rows.instances.at(row.instance).origin;
        return new Refusal("RUST_EXPORT", concat("Several selected functions are exported as ", row.name), siteOf(program, origin));
    }
    appendRow(rows, row);
    return null;
}

// The functions that the caller can use: `main` of an application, or what was selected from the roots of a library.
export function selectExports(program: Program, options: RustOptions): List<Entry> | Refusal {
    let rows = createList<Entry>();
    const count = options.entries.count();
    const main = program.main;
    if (main !== null) {
        if (count !== 0) return refuse("The only entry of an application is its main function");
        const instance = program.rows.instances.at(main);
        appendRow(rows, new Entry(instance.module, instance.name, main));
        return move(rows);
    }
    if (count === 0) return refuse("Nothing of the library was selected");
    let names = new TakenNames();
    for (let position: uint32 = 0; position < count; position += 1) {
        const choice = options.entries.at(position);
        if (choice.position >= program.rows.entries.count()) return refuse("The entry belongs to another program");
        const refused = add(program, rows, names, program.rows.entries.at(choice));
        if (is<Refusal>(refused)) return refused;
    }
    return move(rows);
}
