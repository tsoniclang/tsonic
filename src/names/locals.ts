import { Table } from "../base/table.js";
import { issueBIND01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Constructor, Parameter, Routine } from "../syntax/declaration.js";
import { arrowParameterRole, catchParameterRole, loopItemRole } from "../syntax/declaration-roles.js";
import type { NameId, NodeId } from "../syntax/node.js";
import { Local, Uninitialized } from "../syntax/statement.js";
import type { Syntax } from "../syntax/tree.js";
import { nameId, type DeclarationId } from "./declaration.js";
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

export function bodyOf(syntax: Syntax, definition: NodeId): NodeId | null {
    const data = syntax.production(definition);
    if (is<Constructor>(data) && data.body !== null) return data.body.of(definition);
    if (is<Routine>(data) && data.body !== null) return data.body.of(definition);
    return null;
}

function localName(syntax: Syntax, item: NodeId): NodeId | null {
    const data = syntax.production(item);
    if (is<Local>(data)) return data.name.of(item);
    if (is<Uninitialized>(data)) return data.name.of(item);
    if (!is<Parameter>(data)) return null;
    const role = data.role;
    const local = role.same(arrowParameterRole) || role.same(catchParameterRole) || role.same(loopItemRole);
    return local ? data.name.of(item) : null;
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

    enter(this: mut<LexicalNames>, syntax: Syntax, inputs: Inputs, region: Region, block: NodeId,
        reports: mut<Reports>): boolean {
        const owner = region.owner;
        const body = bodyOf(syntax, syntax.definition(owner.position));
        const outer = body !== null && body.same(block);
        const end = syntax.subtreeEnd(block);
        for (let index: uint32 = 0; index < syntax.childCount(block); index += 1) {
            const item = syntax.child(block, index);
            const name = localName(syntax, item);
            if (name === null) continue;
            const key = nameId(syntax, name);
            const previous = this.resolve(key);
            const parameter = outer ? inputs.valueParameter(syntax, owner, key) : null;
            const prior = parameter ?? (previous !== null && within(syntax, region.root, previous) ? previous : null);
            if (prior !== null) {
                const original = syntax.child(prior, 0);
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(original)))) return false;
                continue;
            }
            appendRow(this.stack, new Shadow(end, key, previous));
            while (this.visible.count() <= key.position) this.visible.append(null);
            this.visible.exchange(key, item);
        }
        return true;
    }
}
