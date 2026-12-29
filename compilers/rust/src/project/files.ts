import { Writer } from "../printer/writer.js";
import { printType, published } from "../printer/types.js";
import { Enumeration, LoanEnum } from "../tree/item.js";
import { appendRow, createList, type List } from "@platform/list";
import { is, move, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { Pattern, StaticValue } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";

// The native test client selects and observes a variant by its payload type.
export class RustVariant {
    readonly owner: string;
    readonly name: string;
    readonly payload: string;

    constructor(owner: string, name: string, payload: string) {
        this.owner = owner;
        this.name = name;
        this.payload = payload;
    }
}

// The allocation harness forces process-lifetime values before measuring
// a call. Keep their names with the file rather than parsing generated Rust.
export class RustFile {
    readonly path: string;
    readonly text: string;
    readonly variants: List<RustVariant>;
    readonly statics: List<string>;

    constructor(path: string, text: string, prefix: string, tree: Tree, root: Tree) {
        this.path = path;
        this.text = text;
        let variants = createList<RustVariant>();
        let statics = createList<string>();
        for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
            const item = tree.items.row(i);
            if (is<Enumeration>(item) || is<LoanEnum>(item)) {
                const owner = published(
                    root,
                    concat("crate::", concat(prefix, is<Enumeration>(item) ? item.name : item.name)),
                );
                const arms = is<Enumeration>(item) ? item.arms : item.arms;
                for (let j: uint32 = 0; j < arms.count; j += 1) {
                    const arm = tree.variants.at(tree.variants.item(arms, j));
                    let writer = new Writer();
                    printType(writer, tree, arm.type);
                    appendRow(variants, new RustVariant(owner, arm.name, writer.finish()));
                }
            }
            if (is<Pattern>(item)) {
                appendRow(statics, concat(prefix, concat("PATTERN_", decimal(item.index))));
            } else if (is<StaticValue>(item) && item.lazy) {
                appendRow(statics, concat(prefix, concat("VALUE_", decimal(item.index))));
            }
        }
        this.variants = move(variants);
        this.statics = move(statics);
    }
}
