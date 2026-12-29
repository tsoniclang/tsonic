import { Id } from "../base/identity/id.js";
import { typeParameters } from "../names/bindings/inputs.js";
import { definitionName, spelling, type DeclarationId } from "../names/declarations/declaration.js";
import type { Bindings } from "../names/resolution/scopes.js";
import type { Program } from "../program/rows/program.js";
import type { Sources } from "../program/templates/sources.js";
import type { Source } from "../program/applications/translation.js";
import { Contract } from "../syntax/nodes/declaration.js";
import { Identifier } from "../syntax/nodes/production.js";
import type { Types } from "../types/formation/formation.js";
import { TypeWriter, type TypeSource } from "../types/relations/type-text.js";
import {
    Application,
    ClassType,
    ConstructorType,
    InterfaceType,
    LibraryType,
    Primitive,
    RecordType,
    SelfType,
    Signature,
    StaticCalculation,
    StaticValue,
    type TypeId,
    TypeRow,
    UnionType,
    Variable,
} from "../types/rows/type-rows.js";
import { DirectCall, ValueCall, type TypedExpression } from "../typing/rows/expressions.js";
import type { Check } from "./check.js";
import type { InspectionView } from "./inspect.js";
import { move, is, type borrow, type mut, type uint32, type owned } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";

export class ContextRow {
    readonly index: uint32;
    readonly owner: uint32;
    readonly type: uint32;
    readonly call: CallRow | null;

    constructor(index: uint32, owner: uint32, type: uint32, call: owned<CallRow | null>) {
        this.index = index;
        this.owner = owner;
        this.type = type;
        this.call = move(call);
    }
}

export class CallRow {
    readonly dispatch: string;
    readonly declaration: uint32 | null;
    readonly signature: uint32;
    readonly receiver: uint32 | null;
    actuals: List<uint32>;

    constructor(dispatch: string, declaration: uint32 | null, signature: uint32, receiver: uint32 | null) {
        this.dispatch = dispatch;
        this.declaration = declaration;
        this.signature = signature;
        this.receiver = receiver;
        this.actuals = createList<uint32>();
    }
}

export class OriginRow {
    readonly input: uint32 | null;
    readonly carried: boolean;
    readonly depth: uint32 | null;
    readonly access: string;
    readonly extent: string;
    path: List<uint32>;
    stored: uint32 | null;
    constructor(input: uint32 | null, carried: boolean, depth: uint32 | null, access: string, extent: string) {
        this.input = input;
        this.carried = carried;
        this.depth = depth;
        this.access = access;
        this.extent = extent;
        this.path = createList<uint32>();
        this.stored = null;
    }
}

export class TypeInfoRow {
    readonly form: string;
    readonly text: string;
    declaration: uint32 | null;
    parts: List<uint32>;
    modes: List<string>;
    resultAccess: string | null;
    origins: List<OriginRow>;
    head: uint32 | null;
    result: uint32 | null;
    members: List<MemberRow>;

    constructor(form: string, text: string) {
        this.form = form;
        this.text = text;
        this.declaration = null;
        this.parts = createList<uint32>();
        this.modes = createList<string>();
        this.result = null;
        this.resultAccess = null;
        this.origins = createList<OriginRow>();
        this.head = null;
        this.members = createList<MemberRow>();
    }
}

export class MemberRow {
    readonly name: string;
    readonly declaration: uint32 | null;
    readonly type: uint32 | null;

    constructor(name: string, declaration: uint32 | null, type: uint32 | null) {
        this.name = name;
        this.declaration = declaration;
        this.type = type;
    }
}

// The program owns the table after publication. On a rejected body check it
// stays with the inspection at the point where the owner would discard it.
function typeTable(view: InspectionView): borrow<Types | null, view> {
    const check: borrow<Check | null> = view.check;
    if (check !== null) {
        const program: borrow<Program | null> = check.program;
        if (program !== null) {
            return program.types;
        }
    }
    return view.source.evidence.types;
}

class Display implements TypeSource {
    private readonly bound: borrow<Bindings, bound>;
    private readonly table: borrow<Types, table>;

    constructor(bound: Bindings, table: Types) {
        this.bound = bound;
        this.table = table;
    }
    types(): borrow<Types> {
        return this.table;
    }

    nameOf(id: DeclarationId): string {
        const syntax = this.bound.syntax();
        const node = this.bound.nameNode(id);
        return is<Identifier>(syntax.production(node)) ? spelling(syntax, node) : "";
    }
    nameOfParameter(variable: Variable): string {
        const syntax = this.bound.syntax();
        const list = typeParameters(syntax, this.bound.definition(variable.declaration));
        if (list === null || variable.position >= syntax.childCount(list)) {
            return "";
        }
        return spelling(syntax, syntax.child(syntax.child(list, variable.position), 0));
    }
}

function callRow(source: Source, bound: Bindings, types: Types, expression: TypedExpression): CallRow | null {
    const meaning = expression.meaning;
    if (is<ValueCall>(meaning)) {
        const signature = source.rows().expressions.at(meaning.callee).type;
        return new CallRow("value", null, signature.position, null);
    }
    if (!is<DirectCall>(meaning)) {
        return null;
    }
    const selected = meaning.target;
    const receiver = selected.owner;
    const name = bound.nameNode(selected.declaration);
    let row = new CallRow(
        selected.bound === null ? "direct" : "requirement",
        name.position,
        selected.header.signature.position,
        receiver === null ? null : receiver.position,
    );
    for (let i: uint32 = 0; i < selected.actuals.count; i += 1) {
        appendRow(row.actuals, types.argument(selected.actuals, i).position);
    }
    return move(row);
}

export function inspectionContexts(view: InspectionView, node: uint32): List<ContextRow> | null {
    const sources: borrow<Sources | null> = view.source.evidence.sources;
    const bound: borrow<Bindings | null> = view.source.bound;
    const types = typeTable(view);
    if (sources === null || bound === null || types === null || node >= bound.syntax().count()) {
        return null;
    }
    let results = createList<ContextRow>();
    for (let i: uint32 = 0; i < sources.retainedCount(); i += 1) {
        const source = sources.retained(i);
        const owner = bound.definition(source.declaration);
        if (node < owner.position || node >= bound.syntax().subtreeEnd(owner)) {
            continue;
        }
        const rows = source.rows();
        for (let j: uint32 = 0; j < rows.expressions.count(); j += 1) {
            const expression = rows.expressions.at(new Id<TypedExpression>(j));
            if (expression.node.position !== node || expression.type.position >= types.count()) {
                continue;
            }
            const call = callRow(source, bound, types, expression);
            const name = bound.nameNode(source.declaration);
            appendRow(results, new ContextRow(i, name.position, expression.type.position, move(call)));
        }
    }
    return move(results);
}

function typeKind(types: Types, id: TypeId): string {
    const shape = types.at(id).shape;
    if (is<Primitive>(shape)) {
        return "primitive";
    }
    if (is<Variable>(shape)) {
        return "variable";
    }
    if (is<Signature>(shape)) {
        return "signature";
    }
    if (is<ClassType>(shape)) {
        return "class";
    }
    if (is<InterfaceType>(shape)) {
        return "interface";
    }
    if (is<LibraryType>(shape)) {
        return "library";
    }
    if (is<UnionType>(shape)) {
        return "union";
    }
    if (is<RecordType>(shape)) {
        return "record";
    }
    if (is<ConstructorType>(shape)) {
        return "constructor";
    }
    if (is<SelfType>(shape)) {
        return "self";
    }
    if (is<Application>(shape)) {
        return "application";
    }
    if (is<StaticValue>(shape)) {
        return "static";
    }
    if (is<StaticCalculation>(shape)) {
        return "calculation";
    }
    return "wildcard";
}

function nominal(types: Types, id: TypeId): DeclarationId | null {
    const shape = types.at(id).shape;
    if (is<ClassType>(shape)) {
        return shape.declaration;
    }
    if (is<InterfaceType>(shape)) {
        return shape.declaration;
    }
    if (is<ConstructorType>(shape)) {
        return shape.declaration;
    }
    if (is<SelfType>(shape)) {
        return shape.owner;
    }
    return null;
}

function resultOrigins(row: mut<TypeInfoRow>, types: Types, id: TypeId): void {
    const binding = types.resultBinding(id);
    row.resultAccess = binding.access.value() ? "owned" : binding.access.mutable() ? "mut" : "borrow";
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const origin = binding.at(i);
        const access = origin.access.value() ? "owned" : origin.access.mutable() ? "mut" : "borrow";
        const extent = origin.shape.leaf() ? "leaf" : origin.shape.subtree() ? "subtree" : "common";
        let entry = new OriginRow(origin.parameter, origin.carried, origin.inputDepth, access, extent);
        const stored = origin.stored;
        if (stored !== null) {
            entry.stored = stored.position;
        }
        for (let j: uint32 = 0; j < origin.fieldCount(); j += 1) {
            appendRow(entry.path, binding.field(i, j).position);
        }
        appendRow(row.origins, move(entry));
    }
}

export function inspectionType(view: InspectionView, type: uint32): TypeInfoRow | null {
    const bound: borrow<Bindings | null> = view.source.bound;
    const types = typeTable(view);
    if (types === null || bound === null || type >= types.count()) {
        return null;
    }
    const id = new Id<TypeRow>(type);
    let writer = new TypeWriter<Display>(0xffff_ffff, false);
    writer.type(new Display(bound, types), id);
    let row = new TypeInfoRow(typeKind(types, id), writer.result());
    const owner = nominal(types, id);
    if (owner !== null) {
        row.declaration = bound.nameNode(owner).position;
        // Declaration extents are syntax positions. A contract owns the ordered
        // members, even if other declarations precede its input file.
        const syntax = bound.syntax();
        const definition = bound.definition(owner);
        const contract = syntax.production(definition);
        if (is<Contract>(contract)) {
            const members = contract.members;
            for (let i: uint32 = 0; i < members.count; i += 1) {
                const member = syntax.child(definition, members.first + i);
                const node = definitionName(syntax, member);
                if (is<Identifier>(syntax.production(node))) {
                    appendRow(row.members, new MemberRow(spelling(syntax, node), node.position, null));
                }
            }
        }
    }
    const shape = types.at(id).shape;
    if (is<Signature>(shape)) {
        for (let i: uint32 = 0; i < types.parameterCount(id); i += 1) {
            appendRow(row.parts, types.parameterType(id, i).position);
            const mode = types.parameterAccess(id, i);
            appendRow(row.modes, mode.owned() ? "owned" : mode.mutable() ? "mut" : "borrow");
        }
        row.result = shape.result.position;
        resultOrigins(row, types, id);
    } else if (is<UnionType>(shape)) {
        for (let i: uint32 = 0; i < types.alternativeCount(id); i += 1) {
            appendRow(row.parts, types.alternative(id, i).position);
        }
    } else if (types.applied(id)) {
        if (is<Application>(shape)) {
            row.head = shape.head.position;
        }
        for (let i: uint32 = 0; i < types.argumentCount(id); i += 1) {
            const part = types.argument(id, i);
            appendRow(row.parts, part.position);
            if (is<RecordType>(shape)) {
                appendRow(row.members, new MemberRow(types.fieldName(id, i), null, part.position));
            }
        }
    }
    return move(row);
}
