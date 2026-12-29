import { PairIndex } from "../base/identity/pair-index.js";
import type { Sources } from "../program/templates/sources.js";
import { Call, Member } from "../syntax/nodes/expression.js";
import { DirectCall, Projection, type TypedExpression } from "../typing/rows/expressions.js";
import { Id } from "../base/identity/id.js";
import type { DeclarationId } from "../names/declarations/declaration.js";
import { type Bindings } from "../names/resolution/scopes.js";
import {
    BinderValue,
    DeclaredType,
    Family,
    firstSource,
    LocalValue,
    NamespaceValue,
    ParameterValue,
    TypeBinder,
} from "../names/declarations/symbol.js";
import { parameters, typeParameters } from "../names/bindings/inputs.js";
import type { Node, NodeId } from "../syntax/nodes/node.js";
import {
    CallableHeader,
    ClassHeader,
    ConstantHeader,
    AliasHeader,
    FieldHeader,
    InterfaceHeader,
    type Declarations,
} from "../signatures/types/publication.js";
import { Constructor, Field, ModuleConstant, Routine } from "../syntax/nodes/declaration.js";
import { Identifier } from "../syntax/nodes/production.js";
import { bindingNameRole, constructorNameRole, decoratorNameRole, operatorBaseName } from "../syntax/tokens/leaves.js";
import type { InspectionView } from "./inspect.js";
import { move, is, type borrow, type mut, type uint32 } from "../platform/core.js";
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
    type: uint32 | null;
    signature: uint32 | null;
    receiver: string | null;
    restricted: boolean;
    rest: uint32 | null;
    inputs: List<uint32>;
    parameters: List<uint32>;

    constructor(node: uint32, name: uint32, parent: uint32 | null) {
        this.node = node;
        this.name = name;
        this.parent = parent;
        this.type = null;
        this.signature = null;
        this.receiver = null;
        this.restricted = false;
        this.rest = null;
        this.inputs = createList<uint32>();
        this.parameters = createList<uint32>();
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
    // Binding sees a family. Only typing may select one of its overloads.
    if (is<Family>(value) && value.count() > 1) {
        return null;
    }
    const declaration = firstSource(value);
    return declaration === null ? null : bound.nameNode(declaration).position;
}

function choice(bound: Bindings, expression: TypedExpression, index: mut<PairIndex>): void {
    const syntax = bound.syntax();
    const meaning = expression.meaning;
    let node = expression.node;
    const written = syntax.production(node);
    let declaration: DeclarationId | null = null;
    if (is<DirectCall>(meaning) && is<Call>(written)) {
        node = written.callee.of(node);
        declaration = meaning.target.declaration;
    } else if (is<Projection>(meaning) && is<Member>(written)) {
        declaration = meaning.field;
    }
    if (declaration === null) {
        return;
    }
    const callee = syntax.production(node);
    if (is<Member>(callee)) {
        node = callee.name.of(node);
    }
    if (!is<Identifier>(syntax.production(node))) {
        return;
    }
    const selected = bound.nameNode(declaration).position;
    const other = index.insert(node.position, 0, selected);
    if (other !== null && other !== selected) {
        // Distinct contexts can disagree. Only callInfo can answer in that case.
        index.insert(node.position, 1, 0);
    }
}

function choices(bound: Bindings, sources: Sources | null): PairIndex {
    let index = new PairIndex();
    if (sources !== null) {
        for (let i: uint32 = 0; i < sources.retainedCount(); i += 1) {
            const rows = sources.retained(i).rows();
            for (let j: uint32 = 0; j < rows.expressions.count(); j += 1) {
                choice(bound, rows.expressions.at(new Id<TypedExpression>(j)), index);
            }
        }
    }
    return move(index);
}

export function inspectionNames(view: InspectionView): List<NameRow> | null {
    const bound: borrow<Bindings | null> = view.source.bound;
    if (bound === null) {
        return null;
    }
    const syntax = bound.syntax();
    const selected = choices(bound, view.source.evidence.sources);
    let rows = createList<NameRow>();
    for (let i: uint32 = 0; i < syntax.count(); i += 1) {
        const id = new Id<Node>(i);
        const data = syntax.production(id);
        if (is<Identifier>(data)) {
            const space = bound.hasType(id) ? "type" : "value";
            const resolved = selected.lookup(i, 0);
            const source =
                resolved === null ? target(bound, id, data) : selected.lookup(i, 1) === null ? resolved : null;
            appendRow(rows, new NameRow(i, syntax.spelling(id, data), data.role.label, space, source));
        }
    }
    return move(rows);
}

function declared(row: mut<DeclarationRow>, bound: Bindings, id: DeclarationId, headers: Declarations | null): void {
    const syntax = bound.syntax();
    const node = bound.definition(id);
    const written = syntax.production(node);
    if (is<Routine>(written)) {
        row.restricted = written.modifiers.restricted;
    } else if (is<Constructor>(written)) {
        row.restricted = written.restricted;
    } else if (is<Field>(written)) {
        row.restricted = written.restricted;
    } else if (is<ModuleConstant>(written)) {
        row.restricted = written.restricted;
    }
    const variables = typeParameters(syntax, node);
    if (variables !== null) {
        for (let i: uint32 = 0; i < syntax.childCount(variables); i += 1) {
            appendRow(row.parameters, syntax.child(variables, i).position);
        }
    }
    const list = parameters(syntax, node);
    if (list !== null) {
        for (let i: uint32 = 0; i < list.count; i += 1) {
            const input = syntax.child(node, list.first + i);
            if (!bound.quoted(input)) {
                appendRow(row.inputs, input.position);
            }
        }
        row.rest = bound.restSlot(id);
    }
    if (headers === null || id.position >= headers.count()) {
        return;
    }
    const header = headers.at(id);
    if (is<CallableHeader>(header)) {
        row.type = header.signature.position;
        row.signature = header.signature.position;
        const receiver = header.receiver;
        if (receiver !== null) {
            row.receiver = receiver.owned() ? "owned" : receiver.mutable() ? "mut" : "borrow";
        }
    } else if (is<FieldHeader>(header)) {
        row.type = header.type.position;
    } else if (is<ClassHeader>(header)) {
        row.type = header.type.position;
    } else if (is<ConstantHeader>(header)) {
        row.type = header.type.position;
    } else if (is<AliasHeader>(header)) {
        row.type = header.target.position;
    } else if (is<InterfaceHeader>(header)) {
        row.type = header.self.position;
    }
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
        let row = new DeclarationRow(bound.definition(id).position, bound.nameNode(id).position, enclosing);
        declared(row, bound, id, view.source.evidence.headers.rows);
        appendRow(rows, move(row));
    }
    return move(rows);
}
