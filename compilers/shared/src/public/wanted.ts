import { move, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { CollectingState } from "../platform/vocabulary.js";
import type { Wanted as Collected, WantedModule } from "../project/wanted.js";

function copied(names: List<string>): List<string> {
    let result = createList<string>();
    for (let position: uint32 = 0; position < rowCount(names); position += 1) {
        appendRow(result, rowAt(names, position));
    }
    return move(result);
}

// `path` is null for the name of a library.
export class WantedRow {
    readonly instance: string;
    readonly specifier: string;
    readonly path: string | null;
    readonly names: List<string>;
    readonly module: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(wanted: WantedModule) {
        this.instance = wanted.address.owner;
        this.specifier = wanted.address.library ? wanted.address.text : wanted.specifier;
        this.path = wanted.address.library ? null : wanted.address.text;
        this.names = copied(wanted.names);
        this.module = wanted.site.key().module;
        this.start = wanted.extent.start;
        this.end = wanted.extent.end;
    }
}

export class Wanted {
    readonly state: CollectingState;
    readonly rows: List<WantedRow>;

    constructor(wanted: Collected) {
        const count = rowCount(wanted.rows);
        let rows = createList<WantedRow>();
        for (let position: uint32 = 0; position < count; position += 1) {
            appendRow(rows, new WantedRow(rowAt(wanted.rows, position)));
        }
        this.state = wanted.stopped ? "stopped" : count === 0 ? "complete" : "open";
        this.rows = move(rows);
    }
}
