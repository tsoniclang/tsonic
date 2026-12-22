import { Uint32Vector } from "../base/uint32-vector.js";
import { chargeAlias, chargeClass, chargeFunction, chargeInterface } from "../diagnostics/charges.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { UnitSource } from "../source/project.js";
import { buildProduction, Visibility } from "./build-production.js";
import { Children } from "./children.js";
import type { Completion, Completions } from "./events.js";
import { FileTree } from "./file-tree.js";
import { formClass, formExternalFunction, formFunction, formInterface, formTypeAlias } from "./forms.js";
import type { FunctionModifier } from "./modifier.js";
import { Node } from "./node.js";

class Item {
    readonly events: Completions;
    readonly header: Visibility;

    constructor(events: owned<Completions>, header: owned<Visibility>) {
        this.events = move(events);
        this.header = move(header);
    }
}

function admitItem(root: Completion, reports: mut<Reports>): boolean {
    const form = root.form();
    if (form.same(formFunction)) return reports.admitNodes(chargeFunction, 4, root.span);
    if (form.same(formExternalFunction)) return reports.admitNodes(chargeFunction, 3, root.span);
    if (form.same(formClass)) return reports.admitNodes(chargeClass, 2, root.span);
    if (form.same(formInterface)) return reports.admitNodes(chargeInterface, 2, root.span);
    if (form.same(formTypeAlias)) return reports.admitNodes(chargeAlias, 3, root.span);
    return true;
}

// Each completion gives the size of its subtree. Visit immediate children in
// reverse, so that popping the pending stack produces a single preorder pass.
function schedule(events: Completions, end: uint32, pending: mut<Uint32Vector>, offsets: mut<Uint32Vector>): void {
    const start = end + 1 - events.at(end).width;
    const mark = pending.count();
    let cursor = end;
    while (cursor > start) {
        const position = cursor - 1;
        pending.append(position);
        cursor -= events.at(position).width;
    }
    let offset: uint32 = 1;
    for (let index = pending.count(); index > mark; index -= 1) {
        offsets.append(offset);
        offset += events.at(pending.at(index - 1)).width;
    }
}

function appendItem(tree: mut<FileTree>, item: Item, pending: mut<Uint32Vector>, reports: mut<Reports>): boolean {
    const last = item.events.count() - 1;
    pending.append(last);
    while (pending.count() !== 0) {
        const position = pending.pop();
        const event = item.events.at(position);
        const start = tree.offsets.count();
        schedule(item.events, position, pending, tree.offsets);
        const parts = new Children(item.events, pending, tree.offsets, start);
        const node = new Node(event.span, event.width, start, parts.count);
        const data = buildProduction(tree.words, tree.source.text(), event, parts,
            position === last ? item.header : null);
        if (data === null) return reports.capacity(event.span);
        tree.append(node, data);
    }
    return true;
}

export class SyntaxBuilder {
    private source: UnitSource;
    private items: List<Item>;
    private width: uint32;

    constructor(unit: owned<UnitSource>) {
        this.source = move(unit);
        this.items = createList<Item>();
        this.width = 1;
    }

    appendItem(this: mut<SyntaxBuilder>, exported: boolean, events: owned<Completions>, reports: mut<Reports>,
        modifier: FunctionModifier | null): boolean {
        const root = events.at(events.count() - 1);
        if (root.width !== events.count()) throw new Error("Unclosed declaration");
        if (!admitItem(root, reports)) return false;
        this.width += root.width;
        appendRow(this.items, new Item(move(events), new Visibility(exported, modifier)));
        return true;
    }

    finish(this: owned<SyntaxBuilder>, complete: boolean, reports: mut<Reports>): FileTree | null {
        const count = rowCount(this.items);
        let tree = new FileTree(move(this.source), complete, this.width, count);
        let position: uint32 = 1;
        for (let index: uint32 = 0; index < count; index += 1) {
            tree.offsets.append(position);
            position += rowAt(this.items, index).events.count();
        }
        let pending = new Uint32Vector(this.width);
        for (let index: uint32 = 0; index < count; index += 1) {
            if (!appendItem(tree, rowAt(this.items, index), pending, reports)) return null;
        }
        return move(tree);
    }
}
