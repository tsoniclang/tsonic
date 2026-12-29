import { IdList } from "../../base/identity/list.js";
import { Table } from "../../base/identity/table.js";
import { issueBIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { ComputedFunction, Constructor, Routine } from "../../syntax/nodes/declaration.js";
import type { NameId, Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { nameId, type DeclarationId } from "../declarations/declaration.js";
import { declaredNames } from "../declarations/destructuring.js";
import type { Inputs } from "./inputs.js";

class Shadow {
    readonly end: uint32;
    readonly name: NameId;
    readonly previous: NodeId | null;

    constructor(end: uint32, name: NameId, previous: NodeId | null) {
        this.end = end;
        this.name = name;
        this.previous = previous;
    }
}

// The block of a function. That of a text can be an expression.
export function bodyOf(syntax: Syntax, definition: NodeId): NodeId | null {
    const data = syntax.production(definition);
    if (is<Constructor>(data) && data.body !== null) {
        return data.body.of(definition);
    }
    if (is<Routine>(data) && data.body !== null) {
        return data.body.of(definition);
    }
    return is<ComputedFunction>(data) ? data.body.of(definition) : null;
}

// A name of an outer block can be declared after the inner block.
function within(syntax: Syntax, root: NodeId, item: NodeId): boolean {
    return item.position >= root.position && item.position < syntax.subtreeEnd(root);
}

// A block shares its declaration region with the parameters of its arrow or handler.
export class Region implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly root: NodeId;

    constructor(owner: DeclarationId, root: NodeId) {
        this.owner = owner;
        this.root = root;
    }
}

export class LexicalNames {
    private visible: Table<string, NodeId | null>;
    private stack: List<Shadow>;

    constructor() {
        this.stack = createList<Shadow>();
        this.visible = new Table<string, NodeId | null>();
    }

    leave(this: mut<LexicalNames>, position: uint32): void {
        while (rowCount(this.stack) !== 0 && rowAt(this.stack, rowCount(this.stack) - 1).end <= position) {
            const shadow = popRow(this.stack);
            this.visible.exchange(shadow.name, shadow.previous);
        }
    }

    resolve(name: NameId): NodeId | null {
        return name.position < this.visible.count() ? this.visible.at(name) : null;
    }

    enter(
        this: mut<LexicalNames>,
        syntax: Syntax,
        inputs: Inputs,
        region: Region,
        block: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const owner = region.owner;
        const definition = syntax.definition(owner.position);
        const body = bodyOf(syntax, definition);
        // The inputs of a function and the names of its body are one region.
        const outer = definition.same(block) || (body !== null && body.same(block));
        const root = outer ? definition : region.root;
        const end = syntax.subtreeEnd(block);
        let names = new IdList<Node>();
        for (let index: uint32 = 0; index < syntax.childCount(block); index += 1) {
            declaredNames(syntax, syntax.child(block, index), names);
        }
        for (let index: uint32 = 0; index < names.count(); index += 1) {
            const item = names.at(index);
            const name = syntax.child(item, 0);
            const key = nameId(syntax, name);
            const previous = this.resolve(key);
            const parameter = outer ? inputs.valueParameter(syntax, owner, key) : null;
            const prior = parameter ?? (previous !== null && within(syntax, root, previous) ? previous : null);
            if (prior !== null) {
                const original = syntax.child(prior, 0);
                const later = name.position > original.position;
                const repeated = syntax.span(later ? name : original);
                if (!reports.report(Finding.plain(issueBIND01, repeated, syntax.span(later ? original : name)))) {
                    return false;
                }
                continue;
            }
            this.declare(end, key, item);
        }
        return true;
    }

    private declare(this: mut<LexicalNames>, end: uint32, name: NameId, item: NodeId): void {
        const previous = this.resolve(name);
        appendRow(this.stack, new Shadow(end, name, previous));
        while (this.visible.count() <= name.position) {
            this.visible.append(null);
        }
        this.visible.exchange(name, item);
    }

    // The names of a pattern of a module, for the defaults in it. The module has the findings.
    pattern(this: mut<LexicalNames>, syntax: Syntax, root: NodeId): void {
        let names = new IdList<Node>();
        for (let index: uint32 = 0; index < syntax.childCount(root); index += 1) {
            declaredNames(syntax, syntax.child(root, index), names);
        }
        for (let index: uint32 = 0; index < names.count(); index += 1) {
            this.declare(syntax.subtreeEnd(root), nameId(syntax, syntax.child(names.at(index), 0)), names.at(index));
        }
    }
}
