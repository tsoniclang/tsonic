import { appendRow, createList, type List } from "@platform/list";
import { is, move, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { Pattern, StaticValue } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";

// The allocation harness forces process-lifetime values before measuring
// a call. Keep their names with the file rather than parsing generated Rust.
export class RustFile {
    readonly path: string;
    readonly text: string;
    readonly statics: List<string>;

    constructor(path: string, text: string, prefix: string, tree: Tree) {
        this.path = path;
        this.text = text;
        let statics = createList<string>();
        for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
            const item = tree.items.row(i);
            if (is<Pattern>(item)) appendRow(statics, concat(prefix, concat("PATTERN_", decimal(item.index))));
            else if (is<StaticValue>(item) && item.lazy) appendRow(statics, concat(prefix, concat("VALUE_", decimal(item.index))));
        }
        this.statics = move(statics);
    }
}
