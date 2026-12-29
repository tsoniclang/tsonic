import { Id } from "../base/identity/id.js";
import { type Bindings } from "../names/resolution/scopes.js";
import {
    BinderValue,
    DeclaredType,
    firstSource,
    LocalValue,
    NamespaceValue,
    ParameterValue,
    TypeBinder,
} from "../names/declarations/symbol.js";
import { typeParameters } from "../names/bindings/inputs.js";
import type { Node, NodeId } from "../syntax/nodes/node.js";
import { Identifier } from "../syntax/nodes/production.js";
import { bindingNameRole, constructorNameRole, decoratorNameRole, operatorBaseName } from "../syntax/tokens/leaves.js";
import type { InspectionView } from "./inspect.js";
import { move, is, type borrow, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";

export class NameRow {
    readonly node: uint32;
    readonly spelling: string;
    readonly role: string;
    readonly space: string;
    readonly declaration: uint32 | null;

    constructor(node: uint32, spelling: string, role: string, space: string, declaration: uint32 | null) {
        this.node = node;
        this.spelling = spelling;
        this.role = role;
        this.space = space;
        this.declaration = declaration;
    }
}

export class DeclarationRow {
    readonly node: uint32;
    readonly name: uint32;
    readonly parent: uint32 | null;

    constructor(node: uint32, name: uint32, parent: uint32 | null) {
        this.node = node;
        this.name = name;
        this.parent = parent;
    }
}

// Use the name node as the common identity. It also exists for a local,
// which has no entry in the top-level declarations table.
function target(bound: Bindings, id: NodeId, data: Identifier): uint32 | null {
    const syntax = bound.syntax();
    const member = bound.memberAt(id);
    if (member !== null) {
        return bound.nameNode(member).position;
    }
    const type = bound.sourceType(id);
    if (is<DeclaredType>(type)) {
        return bound.nameNode(type.owner).position;
    }
    if (is<TypeBinder>(type)) {
        const list = typeParameters(syntax, bound.definition(type.declaration.owner));
        if (list === null || type.position >= syntax.childCount(list)) {
            return null;
        }
        const parameter = syntax.child(list, type.position);
        return syntax.child(parameter, 0).position;
    }
    const role = data.role;
    if (role.same(bindingNameRole)) {
        return id.position;
    }
    if (
        !bound.reads(id) &&
        !role.same(constructorNameRole) &&
        !role.same(decoratorNameRole) &&
        !role.same(operatorBaseName)
    ) {
        return null;
    }
    const value = bound.value(id);
    if (is<LocalValue>(value)) {
        const site = value.site;
        if (is<Identifier>(syntax.production(site))) {
            return site.position;
        }
        return syntax.childCount(site) === 0 ? null : syntax.child(site, 0).position;
    }
    if (is<ParameterValue>(value)) {
        const owner = bound.ownerOf(id);
        if (owner === null) {
            return null;
        }
        const parameter = bound.inputNode(bound.definition(owner), value.slot);
        return syntax.child(parameter, 0).position;
    }
    if (is<NamespaceValue>(value)) {
        return value.site.position;
    }
    if (is<BinderValue>(value)) {
        return value.site.position;
    }
    const declaration = firstSource(value);
    return declaration === null ? null : bound.nameNode(declaration).position;
}

export function inspectionNames(view: InspectionView): List<NameRow> | null {
    const bound: borrow<Bindings | null> = view.source.bound;
    if (bound === null) {
        return null;
    }
    const syntax = bound.syntax();
    let rows = createList<NameRow>();
    for (let i: uint32 = 0; i < syntax.count(); i += 1) {
        const id = new Id<Node>(i);
        const data = syntax.production(id);
        if (is<Identifier>(data)) {
            const space = bound.hasType(id) ? "type" : "value";
            appendRow(rows, new NameRow(i, syntax.spelling(id, data), data.role.label, space, target(bound, id, data)));
        }
    }
    return move(rows);
}

export function inspectionDeclarations(view: InspectionView): List<DeclarationRow> | null {
    const bound: borrow<Bindings | null> = view.source.bound;
    if (bound === null) {
        return null;
    }
    let rows = createList<DeclarationRow>();
    for (let i: uint32 = 0; i < bound.count(); i += 1) {
        const id = bound.declarationAt(i);
        const parent = bound.parent(id);
        const enclosing = parent === null ? null : bound.nameNode(parent).position;
        appendRow(rows, new DeclarationRow(bound.definition(id).position, bound.nameNode(id).position, enclosing));
    }
    return move(rows);
}
