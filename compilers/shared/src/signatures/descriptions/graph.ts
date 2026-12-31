// Part 22 §11. Resolve the graph once, by its public roots. Each edge below
// is checked against the same declaration, including the recursive ones.
import { IdList } from "../../base/identity/list.js";
import { issueLINK07 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Declaration, type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { GraphNames } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { Constructor, Routine } from "../../syntax/nodes/declaration.js";
import {
    kindAbsence,
    kindBoolean,
    kindList,
    kindNominal,
    kindString,
    kindUInt32,
    kindUnion,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { AliasHeader, CallableHeader, ClassHeader, FieldHeader } from "../types/publication.js";

function root(headers: Headers, owner: DeclarationId): TypeId | null {
    const row = headers.at(owner);
    if (is<AliasHeader>(row)) {
        return row.target;
    }
    return is<ClassHeader>(row) ? row.type : null;
}

class Schema {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;
    private readonly types: borrow<Types, headers>;
    readonly reference: TypeId;
    nodes: IdList<Declaration>;

    constructor(bindings: Bindings, headers: Headers, reference: TypeId) {
        this.bindings = bindings;
        this.headers = headers;
        this.types = headers.types();
        this.reference = reference;
        this.nodes = new IdList<Declaration>();
    }

    private named(type: TypeId, name: string): boolean {
        if (!this.types.kind(type).same(kindNominal)) {
            return false;
        }
        const owner = this.types.nominalOwner(type);
        return spelling(this.bindings.syntax(), this.bindings.nameNode(owner)) === name;
    }

    private arm(type: TypeId, name: string): TypeId | null {
        if (!this.types.kind(type).same(kindUnion)) {
            return null;
        }
        for (let i: uint32 = 0; i < this.types.alternativeCount(type); i += 1) {
            const arm = this.types.alternative(type, i);
            if (this.named(arm, name)) {
                return arm;
            }
        }
        return null;
    }

    private field(type: TypeId, name: string): TypeId | null {
        const owner = this.types.nominalOwner(type);
        for (let i: uint32 = 0; i < this.bindings.fieldCount(owner); i += 1) {
            const id = this.bindings.fieldAt(owner, i);
            if (spelling(this.bindings.syntax(), this.bindings.nameNode(id)) !== name) {
                continue;
            }
            const row = this.headers.at(id);
            if (!is<FieldHeader>(row) || !row.frozen || !row.access.value()) {
                return null;
            }
            if (row.restricted !== (name === "declaration" || type.same(this.reference))) {
                return null;
            }
            return row.type;
        }
        return null;
    }

    private list(type: TypeId, name: string): TypeId | null {
        const field = this.field(type, name);
        return field !== null && this.types.kind(field).same(kindList) ? this.types.argument(field, 0) : null;
    }

    private optional(type: TypeId | null, name: string): TypeId | null {
        if (type === null || !this.types.kind(type).same(kindUnion) || this.types.alternativeCount(type) !== 2) {
            return null;
        }
        const first = this.types.alternative(type, 0);
        const second = this.types.alternative(type, 1);
        if (this.types.kind(first).same(kindAbsence) && this.named(second, name)) {
            return second;
        }
        return this.types.kind(second).same(kindAbsence) && this.named(first, name) ? first : null;
    }

    private equality(type: TypeId, method: DeclarationId, name: string): boolean {
        const syntax = this.bindings.syntax();
        const data = syntax.production(this.bindings.definition(method));
        if (
            !is<Routine>(data) ||
            data.body === null ||
            data.modifiers.restricted ||
            this.bindings.typeCount(method) !== 0
        ) {
            return false;
        }
        if (spelling(syntax, this.bindings.nameNode(method)) !== name) {
            return false;
        }
        const row = this.headers.at(method);
        if (!is<CallableHeader>(row) || row.receiver === null || !row.receiver.read() || row.suspension !== null) {
            return false;
        }
        return (
            this.types.parameterCount(row.signature) === 1 &&
            this.types.parameterAccess(row.signature, 0).read() &&
            this.types.parameterType(row.signature, 0).same(type) &&
            this.types.kind(row.bodyResult).same(kindBoolean)
        );
    }

    private node(this: mut<Schema>, type: TypeId, name: string, count: uint32, equality: string): boolean {
        if (!this.named(type, name) || this.types.open(type)) {
            return false;
        }
        const owner = this.types.nominalOwner(type);
        const header = this.headers.at(owner);
        if (
            !is<ClassHeader>(header) ||
            header.rule !== null ||
            header.reference === type.same(this.reference) ||
            this.bindings.typeCount(owner) !== 0 ||
            this.bindings.fieldCount(owner) !== count
        ) {
            return false;
        }
        const id = this.bindings.initializer(owner);
        if (id === null || this.bindings.siblings(id).count() !== 1) {
            return false;
        }
        const syntax = this.bindings.syntax();
        const form = syntax.production(this.bindings.definition(id));
        if (!is<Constructor>(form) || !form.restricted || form.body === null) {
            return false;
        }
        const signature = this.headers.at(id);
        if (!is<CallableHeader>(signature) || this.types.parameterCount(signature.signature) !== count) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const field = this.headers.at(this.bindings.fieldAt(owner, i));
            const input = this.types.input(signature.signature, i);
            if (!is<FieldHeader>(field) || !input.type.same(field.type)) {
                return false;
            }
            const kind = this.types.kind(field.type);
            const owned = kind.same(kindUnion) || kind.same(kindList);
            if (owned ? !input.access.owned() : !input.access.read()) {
                return false;
            }
        }
        let found = false;
        for (let n = owner.position + 1; n < this.bindings.count(); n += 1) {
            const member = this.bindings.declarationAt(n);
            const parent = this.bindings.parent(member);
            if (parent === null || !parent.same(owner)) {
                break;
            }
            if (member.same(id) || is<FieldHeader>(this.headers.at(member))) {
                continue;
            }
            if (found || equality === "" || !this.equality(type, member, equality)) {
                return false;
            }
            found = true;
        }
        this.nodes.append(owner);
        return found === (equality !== "");
    }

    private matches(type: TypeId, name: string, expected: TypeId): boolean {
        const field = this.field(type, name);
        return field !== null && field.same(expected);
    }

    private elements(type: TypeId, name: string, expected: TypeId): boolean {
        const element = this.list(type, name);
        return element !== null && element.same(expected);
    }

    private structure(this: mut<Schema>, record: TypeId, nominal: TypeId): boolean {
        const text = this.types.existingPrimitive(kindString);
        const flag = this.types.existingPrimitive(kindBoolean);
        const field = this.list(record, "fields");
        if (
            field === null ||
            !this.node(field, "FieldAst", 2, "") ||
            !this.matches(field, "name", text) ||
            !this.matches(field, "type", this.reference) ||
            !this.elements(nominal, "fields", field)
        ) {
            return false;
        }
        const construction = this.optional(this.field(nominal, "construction"), "ConstructorAst");
        if (
            construction === null ||
            !this.node(construction, "ConstructorAst", 2, "") ||
            !this.elements(construction, "missing", field)
        ) {
            return false;
        }
        const input = this.list(construction, "inputs");
        if (
            input === null ||
            !this.node(input, "InputAst", 4, "") ||
            !this.matches(input, "name", text) ||
            !this.matches(input, "type", this.reference) ||
            !this.matches(input, "owned", flag) ||
            !this.matches(input, "rest", flag)
        ) {
            return false;
        }
        const argument = this.optional(this.list(nominal, "arguments"), "TypeReference");
        return (
            argument !== null &&
            argument.same(this.reference) &&
            this.matches(nominal, "hidden", flag) &&
            this.matches(nominal, "drop", flag) &&
            this.matches(nominal, "finish", flag) &&
            this.matches(nominal, "declaration", this.types.existingPrimitive(kindUInt32))
        );
    }

    data(this: mut<Schema>, result: TypeId): boolean {
        if (!this.types.kind(result).same(kindUnion) || this.types.alternativeCount(result) !== 8) {
            return false;
        }
        const reference = this.reference;
        const index = this.types.existingPrimitive(kindUInt32);
        if (!this.node(reference, "TypeReference", 1, "same") || !this.matches(reference, "type", index)) {
            return false;
        }
        const basic = this.arm(result, "BasicType");
        const refined = this.arm(result, "RefinedType");
        const list = this.arm(result, "ListType");
        const array = this.arm(result, "ArrayType");
        const union = this.arm(result, "UnionType");
        const record = this.arm(result, "RecordType");
        const nominal = this.arm(result, "ClassType");
        const later = this.arm(result, "LaterType");
        if (
            basic === null ||
            refined === null ||
            list === null ||
            array === null ||
            union === null ||
            record === null ||
            nominal === null ||
            later === null
        ) {
            return false;
        }
        return (
            this.node(basic, "BasicType", 1, "") &&
            this.matches(basic, "name", this.types.existingPrimitive(kindString)) &&
            this.node(refined, "RefinedType", 1, "") &&
            this.matches(refined, "base", reference) &&
            this.node(list, "ListType", 1, "") &&
            this.matches(list, "element", reference) &&
            this.node(array, "ArrayType", 2, "") &&
            this.matches(array, "element", reference) &&
            this.matches(array, "length", index) &&
            this.node(union, "UnionType", 2, "") &&
            this.elements(union, "members", reference) &&
            this.matches(union, "absent", this.types.existingPrimitive(kindBoolean)) &&
            this.node(record, "RecordType", 1, "") &&
            this.node(nominal, "ClassType", 7, "sameDeclaration") &&
            this.node(later, "LaterType", 0, "") &&
            this.structure(record, nominal)
        );
    }

    functions(this: mut<Schema>, arrow: TypeId): boolean {
        const reference = this.reference;
        if (!this.node(arrow, "FunctionAst", 2, "") || !this.elements(arrow, "inputs", reference)) {
            return false;
        }
        const result = this.field(arrow, "result");
        if (result === null || !this.types.kind(result).same(kindUnion) || this.types.alternativeCount(result) !== 5) {
            return false;
        }
        const input = this.arm(result, "InputRead");
        const field = this.arm(result, "FieldRead");
        const value = this.arm(result, "WrittenValue");
        const operation = this.arm(result, "OperationAst");
        const later = this.arm(result, "LaterExpression");
        const text = this.types.existingPrimitive(kindString);
        if (input === null || field === null || value === null || operation === null || later === null) {
            return false;
        }
        return (
            this.node(input, "InputRead", 2, "") &&
            this.matches(input, "type", reference) &&
            this.matches(input, "position", this.types.existingPrimitive(kindUInt32)) &&
            this.node(field, "FieldRead", 3, "") &&
            this.matches(field, "type", reference) &&
            this.matches(field, "object", result) &&
            this.matches(field, "name", text) &&
            this.node(value, "WrittenValue", 2, "") &&
            this.matches(value, "type", reference) &&
            this.matches(value, "text", text) &&
            this.node(operation, "OperationAst", 3, "") &&
            this.matches(operation, "type", reference) &&
            this.matches(operation, "name", text) &&
            this.elements(operation, "inputs", result) &&
            this.node(later, "LaterExpression", 0, "")
        );
    }
}

function check(bindings: Bindings, headers: Headers, graph: GraphNames, nodes: mut<IdList<Declaration>>): boolean {
    const result = root(headers, graph.result.owner);
    const reference = root(headers, graph.reference.owner);
    const arrow = root(headers, graph.arrow.owner);
    if (result === null || reference === null || arrow === null) {
        return false;
    }
    let schema = new Schema(bindings, headers, reference);
    if (!schema.data(result) || !schema.functions(arrow)) {
        return false;
    }
    for (let i: uint32 = 0; i < schema.nodes.count(); i += 1) {
        nodes.append(schema.nodes.at(i));
    }
    return true;
}

export function bindGraph(bindings: mut<Bindings>, headers: Headers, reports: mut<Reports>): boolean {
    const graph = bindings.graph();
    if (graph === null) {
        return true;
    }
    let nodes = new IdList<Declaration>();
    if (!check(bindings, headers, graph, nodes)) {
        reports.report(
            Finding.unavailable(
                issueLINK07,
                bindings.syntax().span(graph.site),
                "ast",
                "The AST declarations do not form one complete read-only graph with private constructors.",
            ),
        );
        return false;
    }
    for (let i: uint32 = 0; i < nodes.count(); i += 1) {
        bindings.graphNode(nodes.at(i));
    }
    return true;
}
