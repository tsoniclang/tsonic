import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { typeParameters } from "../names/bindings/inputs.js";
import { definitionName, spelling, type DeclarationId } from "../names/declarations/declaration.js";
import type { Bindings } from "../names/resolution/scopes.js";
import { Counter } from "../diagnostics/counter.js";
import { budgetWork } from "../diagnostics/dimensions.js";
import { Reports } from "../diagnostics/reports.js";
import type { Sources, ObservedBody } from "../program/templates/sources.js";
import type { Source } from "../program/applications/translation.js";
import { Contract } from "../syntax/nodes/declaration.js";
import { Identifier } from "../syntax/nodes/production.js";
import type { Types } from "../types/formation/formation.js";
import { TypeWriter, type TypeSource } from "../types/relations/type-text.js";
import {
    Application,
    BaseProjection,
    ClassType,
    ConstructorType,
    InterfaceType,
    LibraryType,
    Primitive,
    RecordType,
    Refinement,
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
import type { Substitutions } from "../types/relations/substitution.js";
import type { InspectionView } from "./inspect.js";
import { move, is, type borrow, type mut, type uint32, type owned } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";

export class ContextRow {
    instance: uint32 | null;
    specialized: boolean;
    receiver: uint32 | null;
    actuals: List<uint32>;
    readonly index: uint32;
    readonly owner: uint32;
    readonly type: uint32;
    readonly call: CallRow | null;

    constructor(index: uint32, owner: uint32, type: uint32, call: owned<CallRow | null>) {
        this.instance = null;
        this.specialized = false;
        this.receiver = null;
        this.actuals = createList<uint32>();
        this.index = index;
        this.owner = owner;
        this.type = type;
        this.call = move(call);
    }
}

export class CallRow {
    instance: uint32 | null;
    readonly dispatch: string;
    readonly declaration: uint32 | null;
    readonly signature: uint32;
    readonly receiver: uint32 | null;
    actuals: List<uint32>;

    constructor(dispatch: string, declaration: uint32 | null, signature: uint32, receiver: uint32 | null) {
        this.instance = null;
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

export class ConditionRow {
    readonly name: string;
    inputs: List<uint32>;

    constructor(name: string) {
        this.name = name;
        this.inputs = createList<uint32>();
    }
}

export class TypeInfoRow {
    readonly form: string;
    readonly text: string;
    declaration: uint32 | null;
    base: uint32 | null;
    conditions: List<ConditionRow>;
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
        this.base = null;
        this.conditions = createList<ConditionRow>();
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

// The only substitution available here is the one the compiler actually made.
// An open type absent from a pruned branch has no closed answer.
class ContextReader {
    private readonly absent: null;
    private readonly types: borrow<Types, types>;
    private readonly bound: borrow<Bindings, bound>;
    private readonly sources: borrow<Sources, sources>;

    constructor(types: Types, bound: Bindings, sources: Sources) {
        this.types = types;
        this.bound = bound;
        this.sources = sources;
        this.absent = null;
    }

    private type(id: TypeId, body: ObservedBody | null): uint32 | null {
        if (body === null || body.relocation === null || !this.types.open(id)) {
            return id.position;
        }
        return body.relocation.lookup(id.position, 0);
    }

    private callee(body: ObservedBody | null, node: uint32): borrow<ObservedBody | null, this> {
        if (body === null || body.calls.lookup(node, 1) !== null || this.sources.applications === null) {
            return this.absent;
        }
        const target = body.calls.lookup(node, 0);
        if (target === null) {
            return this.absent;
        }
        for (let i: uint32 = 0; i < this.sources.applications.count(); i += 1) {
            const row = this.sources.applications.at(new Id<ObservedBody>(i));
            if (row.instance === target) {
                return row;
            }
        }
        return this.absent;
    }

    private call(source: Source, expression: TypedExpression, body: ObservedBody | null): CallRow | null {
        const meaning = expression.meaning;
        const callee = this.callee(body, expression.node.position);
        if (is<ValueCall>(meaning)) {
            const signature = this.type(source.rows().expressions.at(meaning.callee).type, body);
            if (signature === null) {
                return null;
            }
            let value = new CallRow("value", null, signature, null);
            value.instance = callee === null ? null : callee.instance;
            return move(value);
        }
        if (!is<DirectCall>(meaning)) {
            return null;
        }
        const selected = meaning.target;
        const name = this.bound.nameNode(selected.declaration);
        const receiver = selected.owner;
        const signature = callee === null ? this.type(selected.header.signature, body) : callee.signature.position;
        if (signature === null) {
            return null;
        }
        let row = new CallRow(
            selected.bound === null ? "direct" : "requirement",
            name.position,
            signature,
            receiver === null ? null : this.type(receiver, body),
        );
        row.instance = callee === null ? null : callee.instance;
        const actuals = callee === null ? selected.actuals : callee.key.actuals;
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            const actual = this.type(this.types.argument(actuals, i), body);
            if (actual === null) {
                return null;
            }
            appendRow(row.actuals, actual);
        }
        return move(row);
    }

    private context(
        index: uint32,
        source: Source,
        expression: TypedExpression,
        body: ObservedBody | null,
    ): ContextRow | null {
        const type = this.type(expression.type, body);
        if (type === null) {
            return null;
        }
        const name = this.bound.nameNode(source.declaration);
        let context = new ContextRow(index, name.position, type, this.call(source, expression, body));
        if (body !== null) {
            context.instance = body.instance;
            context.specialized = body.relocation !== null;
            const owner = body.key.owner;
            context.receiver = owner === null ? null : owner.position;
            const actuals = body.key.actuals;
            for (let i: uint32 = 0; i < actuals.count; i += 1) {
                appendRow(context.actuals, this.types.argument(actuals, i).position);
            }
        }
        return move(context);
    }

    private definition(source: Source): borrow<ObservedBody | null, this> {
        const applications: borrow<Arena<ObservedBody> | null> = this.sources.applications;
        if (applications !== null) {
            for (let i: uint32 = 0; i < applications.count(); i += 1) {
                const body = applications.at(new Id<ObservedBody>(i));
                if (body.key.declaration().position === source.declaration.position && body.relocation === null) {
                    return body;
                }
            }
        }
        return this.absent;
    }

    collect(index: uint32, source: Source, expression: TypedExpression, results: mut<List<ContextRow>>): void {
        const applications: borrow<Arena<ObservedBody> | null> = this.sources.applications;
        const definition = this.context(index, source, expression, this.definition(source));
        if (definition !== null) {
            appendRow(results, move(definition));
        }
        if (applications === null) {
            return;
        }
        for (let i: uint32 = 0; i < applications.count(); i += 1) {
            const body = applications.at(new Id<ObservedBody>(i));
            if (body.key.declaration().position !== source.declaration.position || body.relocation === null) {
                continue;
            }
            const closed = this.context(this.sources.retainedCount() + i, source, expression, body);
            if (closed !== null) {
                appendRow(results, move(closed));
            }
        }
    }
}

export function inspectionContexts(view: InspectionView, node: uint32): List<ContextRow> | null {
    const sources: borrow<Sources | null> = view.source.evidence.sources;
    const bound: borrow<Bindings | null> = view.source.bound;
    const types: borrow<Types | null> = view.source.evidence.types;
    if (sources === null || bound === null || types === null || node >= bound.syntax().count()) {
        return null;
    }
    let results = createList<ContextRow>();
    const reader = new ContextReader(types, bound, sources);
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
            reader.collect(i, source, expression, results);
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
    if (is<BaseProjection>(shape)) {
        return "base";
    }
    if (is<Refinement>(shape)) {
        return "refinement";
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

export function inspectionMemberType(view: mut<InspectionView>, receiver: uint32, template: uint32): uint32 | null {
    let types: mut<Types | null> = view.source.evidence.types;
    const bound: borrow<Bindings | null> = view.source.bound;
    if (types === null || bound === null || receiver >= types.count() || template >= types.count()) {
        return null;
    }
    const id = new Id<TypeRow>(receiver);
    const member = new Id<TypeRow>(template);
    const owner = nominal(types, id);
    if (owner === null) {
        return null;
    }
    if (!types.applied(id) || types.argumentCount(id) === 0 || !types.open(member)) {
        return template;
    }
    let substitutions: mut<Substitutions | null> = view.source.evidence.headers.substitutions;
    const limits = view.source.queryLimits;
    if (substitutions === null || limits === null) {
        return null;
    }
    let reports = new Reports(limits, new Counter(budgetWork, limits.analysis.work));
    const site = bound.syntax().span(bound.definition(owner));
    const mark = substitutions.mark();
    const result = substitutions.member(types, id, member, reports, site);
    if (result === null || reports.stopped() || reports.hasErrors()) {
        substitutions.rewind(mark);
        return null;
    }
    substitutions.requirements().keep(mark);
    return result.position;
}

// Keep fixed inputs in order and omit each occurrence of the base value.
export function inspectionType(view: InspectionView, type: uint32): TypeInfoRow | null {
    const bound: borrow<Bindings | null> = view.source.bound;
    const types: borrow<Types | null> = view.source.evidence.types;
    if (types === null || bound === null || type >= types.count()) {
        return null;
    }
    const id = new Id<TypeRow>(type);
    let writer = new TypeWriter<Display>(0xffff_ffff, false);
    const display = new Display(bound, types);
    writer.type(display, id);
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
    if (is<BaseProjection>(shape)) {
        appendRow(row.parts, shape.subject.position);
    } else if (is<Refinement>(shape)) {
        row.base = shape.base.position;
        let condition = new ConditionRow(display.nameOf(shape.call.target));
        for (let i: uint32 = 0; i < shape.inputs.count; i += 1) {
            const input = types.argument(shape.inputs, i);
            if (!input.same(shape.base)) {
                appendRow(condition.inputs, input.position);
            }
        }
        appendRow(row.conditions, move(condition));
    } else if (is<Signature>(shape)) {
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
