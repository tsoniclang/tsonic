import { contractInterface } from "../tokens/declaration-roles.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { chargeAlias, chargeClass, chargeFunction, chargeInterface } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, Error, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { UnitSource } from "../../source/project.js";
import { Spelling, type Completion, type Completions } from "./events.js";
import { FileTree } from "./file-tree.js";
import { Id } from "../../base/identity/id.js";
import { Routine, Contract, externalOperation, TypeAlias } from "../nodes/declaration.js";
import { Identifier, type Production } from "../nodes/production.js";

function admitItem(root: Completion, reports: mut<Reports>): boolean {
    const data = root.data;
    if (is<Routine>(data)) {
        const count: uint32 = externalOperation(data) ? 2 : 3;
        const result: uint32 = data.result === null ? 0 : 1;
        return reports.admitNodes(chargeFunction, count + result, root.span);
    }
    if (is<Contract>(data)) {
        const charge = data.role.same(contractInterface) ? chargeInterface : chargeClass;
        return reports.admitNodes(charge, 2, root.span);
    }
    if (is<TypeAlias>(data)) {
        return reports.admitNodes(chargeAlias, 3, root.span);
    }
    return true;
}

function intern(tree: mut<FileTree>, event: Completion): Production | null {
    const data = event.data;
    if (!is<Spelling>(data)) {
        return data;
    }
    const span = event.span;
    const word = data.decoded ?? tree.source.text().slice(span.start(), span.end());
    if (word === null) {
        throw new Error("Name outside source");
    }
    // Every distinct word already has an admitted node. Report a storage limit if the table cannot grow.
    const index = tree.words.intern(word);
    return index === null ? null : new Identifier(data.role, new Id<string>(index));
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

function appendItem(
    tree: mut<FileTree>,
    item: Completions,
    pending: mut<Uint32Vector>,
    reports: mut<Reports>,
): boolean {
    const last = item.count() - 1;
    pending.append(last);
    while (pending.count() !== 0) {
        const position = pending.pop();
        const event = item.at(position);
        const start = tree.offsets.count();
        schedule(item, position, pending, tree.offsets);
        const data = intern(tree, event);
        if (data === null) {
            return reports.capacity(event.span);
        }
        tree.append(event.span, event.width, start, data);
    }
    return true;
}

export class SyntaxBuilder {
    private items: List<Completions>;
    private width: uint32;

    constructor() {
        this.items = createList<Completions>();
        this.width = 1;
    }

    appendItem(this: mut<SyntaxBuilder>, events: owned<Completions>, reports: mut<Reports>): boolean {
        const root = events.at(events.count() - 1);
        if (root.width !== events.count()) {
            throw new Error("Unclosed declaration");
        }
        if (!admitItem(root, reports)) {
            return false;
        }
        this.width += root.width;
        appendRow(this.items, move(events));
        return true;
    }

    finish(unit: owned<UnitSource>, complete: boolean, reports: mut<Reports>): FileTree | null {
        const count = rowCount(this.items);
        let tree = new FileTree(move(unit), complete, this.width, count);
        let position: uint32 = 1;
        for (let index: uint32 = 0; index < count; index += 1) {
            tree.offsets.append(position);
            position += rowAt(this.items, index).count();
        }
        let pending = new Uint32Vector(this.width);
        for (let index: uint32 = 0; index < count; index += 1) {
            if (!appendItem(tree, rowAt(this.items, index), pending, reports)) {
                return null;
            }
        }
        return move(tree);
    }
}
