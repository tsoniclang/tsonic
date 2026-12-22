import { formOf, type SyntaxForm, formClass, formDecorator, formFalseArgument, formFloatLiteral,
    formGroupedExpression, formIntegerArgument, formIntegerLiteral, formInterface, formMethod,
    formNegativeArgument, formOperatorKey, formPrivate, formPublic, formReadonly, formStatic,
    formStaticMethod, formTrueArgument, formTypeApplication, formTypeHead } from "./forms.js";
import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Activity } from "../diagnostics/charges.js";
import type { Location, SourceIndex } from "../diagnostics/location.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, Error, invalidRange, isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import type { ExternalRules } from "../source/external.js";
import type { Span } from "../source/span.js";
import type { Child, Siblings } from "./children.js";
import type { Constructor, Contract, Field, ModuleConstant, Parameter, Routine, TypeAlias } from "./declaration.js";
import type { Arrow, Binary, Call, Construct, Unary } from "./expression.js";
import type { ExternalSlot } from "./external-slot.js";
import { type ParsedFile, SyntaxFile } from "./file.js";
import type { FunctionModifier } from "./modifier.js";
import type { NameId, Node, NodeId } from "./node.js";
import type { Identifier, Production } from "./production.js";
import type { ForLoop, Handler, Local, Protected, Uninitialized, WhileLoop } from "./statement.js";
import type { FunctionType } from "./type-syntax.js";

function resolve(parent: NodeId, child: Child | null): NodeId | null {
    return child === null ? null : child.of(parent);
}

export class Syntax implements SourceIndex {
    private files: List<SyntaxFile>;
    private units: Uint32Vector;
    private definitions: Uint32Vector;
    private ends: Uint32Vector;
    private parents: Uint32Vector;
    private readonly names: uint32;

    constructor(sources: owned<List<ParsedFile>>) {
        this.files = createList<SyntaxFile>();
        const count = rowCount(sources);
        if (count === 0) throw new Error("Missing project roots");
        let nodes: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const file = rowAt(sources, position);
            if (position !== 0 && rowAt(sources, position - 1).unit().key().compare(file.unit().key()) >= 0) {
                throw new Error("Unordered project sources");
            }
            nodes += file.count();
        }
        for (let left: uint32 = 0; left < count - 1 - left; left += 1) swapRows(sources, left, count - 1 - left);
        this.units = new Uint32Vector(nodes);
        this.units.reserve(nodes);
        this.definitions = new Uint32Vector(nodes);
        this.parents = new Uint32Vector(nodes);
        this.ends = new Uint32Vector(nodes);
        let names: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = this.units.count();
            appendRow(this.files, new SyntaxFile(popRow(sources), position, start, names));
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            names += file.rows.words.count();
            for (let index: uint32 = 0; index < file.count(); index += 1) this.units.append(position);
        }
        this.names = names;
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = rowAt(this.files, position).start;
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            const items = file.rows.at(0).childCount;
            for (let index: uint32 = 0; index < items; index += 1) {
                const local = file.rows.offsets.at(index);
                const form = formOf(file.rows.production(local));
                if (!form.moduleDeclaration()) continue;
                const owner = this.definitions.count();
                this.definitions.append(start + local);
                this.parents.append(0);
                const end = start + local + file.rows.at(local).width;
                if (form.same(formClass) || form.same(formInterface)) {
                    const root = new Id<Node>(start + local);
                    for (let slot: uint32 = 0; slot < this.childCount(root); slot += 1) {
                        const member = this.child(root, slot);
                        const kind = this.kind(member);
                        if (!kind.memberDeclaration()) continue;
                        this.ends.append(member.position);
                        this.definitions.append(member.position);
                        this.parents.append(owner + 1);
                    }
                }
                this.ends.append(end);
            }
        }
    }

    count(): uint32 { return this.units.count(); }
    nameCount(): uint32 { return this.names; }
    fileCount(): uint32 { return rowCount(this.files); }
    file(position: owned<uint32>): borrow<SyntaxFile> { return rowAt(this.files, position); }
    fileOf(node: owned<NodeId>): borrow<SyntaxFile> { return rowAt(this.files, this.units.at(node.position)); }

    external(slot: owned<ExternalSlot>): borrow<ExternalRules> {
        return this.fileOf(slot.definition).parsed.unit().external(slot.position);
    }

    belongsTo(position: uint32, owner: uint32): boolean {
        const parent = this.containingDeclaration(position);
        return parent !== null && parent === owner;
    }

    containingDeclaration(position: uint32): uint32 | null {
        const parent = this.parents.at(position);
        return parent === 0 ? null : parent - 1;
    }

    definitionEnd(position: uint32): uint32 { return this.ends.at(position); }
    definitionCount(): uint32 { return this.definitions.count(); }
    definition(position: uint32): NodeId { return new Id<Node>(this.definitions.at(position)); }

    admitPass(phase: Activity, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.fileCount(); position += 1) {
            const file = this.file(position);
            if (!reports.admitWork(phase, file.parsed.count(), this.span(file.root()))) return false;
        }
        return true;
    }

    location(span: Span): Location {
        const key = span.key();
        let start: uint32 = 0;
        let limit = this.fileCount();
        while (start < limit) {
            const width = limit - start;
            const middle = start + (width - width % 2) / 2;
            const file: borrow<ParsedFile> = this.file(middle).parsed;
            const order = file.unit().key().compare(key);
            if (order === 0) return file.location(span);
            if (order < 0) start = middle + 1;
            else limit = middle;
        }
        throw new Error("Unreached source");
    }

    private row(node: NodeId): Node {
        const file = this.fileOf(node);
        return file.parsed.rows.at(node.position - file.start);
    }

    production(node: NodeId): Production {
        const file = this.fileOf(node);
        return file.parsed.rows.production(node.position - file.start);
    }

    kind(node: NodeId): SyntaxForm {
        const file = this.fileOf(node);
        return formOf(file.parsed.rows.production(node.position - file.start));
    }

    span(node: NodeId): Span { return this.row(node).span; }
    subtreeEnd(node: NodeId): uint32 { return node.position + this.row(node).width; }
    childCount(node: NodeId): uint32 { return this.row(node).childCount; }

    child(node: NodeId, position: uint32): NodeId {
        const file = this.fileOf(node);
        const row = file.parsed.rows.at(node.position - file.start);
        if (!isUint32(position) || position >= row.childCount) invalidRange("Invalid child position");
        return new Id<Node>(node.position + file.parsed.rows.offsets.at(row.firstChild + position));
    }

    literalOnly(node: NodeId): boolean {
        const data = this.production(node);
        if (is<Binary>(data)) return data.literalOnly;
        if (is<Unary>(data)) return data.literalOnly;
        const form = this.kind(node);
        return form.same(formIntegerLiteral) || form.same(formFloatLiteral);
    }

    staticLiteral(site: NodeId): boolean {
        const form = this.kind(site);
        return form.same(formIntegerArgument) || form.same(formNegativeArgument) || form.same(formTrueArgument) || form.same(formFalseArgument);
    }

    typeArguments(call: NodeId): NodeId | null {
        const data = this.production(call);
        return is<Call>(data) ? resolve(call, data.typeArguments) : null;
    }

    firstArgument(call: NodeId): uint32 {
        const data = this.production(call);
        if (is<Call>(data)) return data.inputs.first;
        if (is<Construct>(data)) return data.inputs.first;
        return 0;
    }

    argumentCount(call: NodeId): uint32 { return this.childCount(call) - this.firstArgument(call); }
    argument(call: NodeId, slot: uint32): NodeId { return this.child(call, this.firstArgument(call) + slot); }

    ungroup(site: NodeId): NodeId {
        let node = site;
        while (this.kind(node).same(formGroupedExpression)) node = this.child(node, 0);
        return node;
    }

    localType(node: NodeId): NodeId | null {
        const data = this.production(node);
        if (is<Local>(data)) return resolve(node, data.annotation);
        if (is<Uninitialized>(data)) return data.annotation.of(node);
        if (is<Parameter>(data)) return resolve(node, data.annotation);
        if (is<ModuleConstant>(data)) return resolve(node, data.annotation);
        throw new Error("Expected local binding");
    }

    constantValue(definition: NodeId): NodeId {
        const data = this.production(definition);
        if (!is<ModuleConstant>(data)) throw new Error("Not a module constant");
        return data.value.of(definition);
    }

    loopBody(loop: NodeId): NodeId {
        const data = this.production(loop);
        if (is<WhileLoop>(data)) return data.body.of(loop);
        if (is<ForLoop>(data)) return data.body.of(loop);
        throw new Error("Expected loop");
    }

    loopInitializer(loop: NodeId): NodeId | null {
        const data = this.production(loop);
        return is<ForLoop>(data) ? resolve(loop, data.initializer) : null;
    }

    loopTest(loop: NodeId): NodeId | null {
        const data = this.production(loop);
        if (is<WhileLoop>(data)) return data.test.of(loop);
        return is<ForLoop>(data) ? resolve(loop, data.test) : null;
    }

    loopStep(loop: NodeId): NodeId | null {
        const data = this.production(loop);
        return is<ForLoop>(data) ? resolve(loop, data.update) : null;
    }

    decorator(definition: NodeId): NodeId | null {
        const form = this.kind(definition);
        if (!form.same(formClass) && !form.same(formMethod)) return null;
        const first = this.child(definition, 0);
        return this.kind(first).same(formDecorator) ? first : null;
    }

    namePosition(definition: NodeId): uint32 {
        const first = this.kind(this.child(definition, 0));
        if (first.same(formDecorator)) {
            const next = this.kind(this.child(definition, 1));
            return next.same(formPrivate) || next.same(formPublic) ? 2 : 1;
        }
        if (first.same(formPrivate) || first.same(formPublic)) {
            const next = this.kind(this.child(definition, 1));
            return next.same(formReadonly) || next.same(formStatic) ? 2 : 1;
        }
        return first.same(formStatic) || first.same(formReadonly) ? 1 : 0;
    }

    operatorKey(definition: NodeId): NodeId | null {
        if (!this.kind(definition).same(formStaticMethod)) return null;
        const key = this.child(definition, this.namePosition(definition));
        return this.kind(key).same(formOperatorKey) ? key : null;
    }

    definitionName(definition: NodeId): NodeId {
        const site = this.child(definition, this.namePosition(definition));
        return this.kind(site).same(formOperatorKey) ? this.child(site, 1) : site;
    }

    restricted(definition: NodeId): boolean {
        return this.kind(this.child(definition, this.decorator(definition) === null ? 0 : 1)).same(formPrivate);
    }

    readonlyField(field: NodeId): boolean {
        const data = this.production(field);
        if (!is<Field>(data)) throw new Error("Expected a field");
        return data.frozen;
    }

    fieldType(field: NodeId): NodeId {
        const data = this.production(field);
        if (!is<Field>(data)) throw new Error("Expected a field");
        return data.annotation.of(field);
    }

    typeParameters(definition: NodeId): NodeId | null {
        const data = this.production(definition);
        if (is<Contract>(data)) return resolve(definition, data.header.parameters);
        if (is<Routine>(data)) return resolve(definition, data.parameters.typeParameters);
        if (is<TypeAlias>(data)) return resolve(definition, data.parameters);
        return null;
    }

    implementations(definition: NodeId): NodeId | null {
        const data = this.production(definition);
        return is<Contract>(data) ? resolve(definition, data.header.implementations) : null;
    }

    constraintHead(constraint: NodeId): NodeId {
        const head = this.kind(constraint).same(formTypeApplication) ? this.child(constraint, 0) : constraint;
        if (!this.kind(head).same(formTypeHead)) throw new Error("Expected a constraint");
        return head;
    }

    typeParameterCount(definition: NodeId): uint32 {
        const list = this.typeParameters(definition);
        return list === null ? 0 : this.childCount(list);
    }

    aliasTarget(definition: NodeId): NodeId {
        const data = this.production(definition);
        if (!is<TypeAlias>(data)) throw new Error("Expected alias");
        return data.target.of(definition);
    }

    isTemplate(position: uint32): boolean {
        const definition = this.definition(position);
        if (this.typeParameterCount(definition) !== 0) return true;
        const parent = this.containingDeclaration(position);
        if (parent === null) return false;
        return !this.kind(definition).same(formStaticMethod) && this.typeParameterCount(this.definition(parent)) !== 0;
    }

    receiver(definition: NodeId): NodeId | null {
        const data = this.production(definition);
        return is<Routine>(data) ? resolve(definition, data.parameters.receiver) : null;
    }

    arrowBody(node: NodeId): NodeId {
        const data = this.production(node);
        if (!is<Arrow>(data)) throw new Error("Expected arrow");
        return data.body.of(node);
    }

    arrowResult(node: NodeId): NodeId | null {
        const data = this.production(node);
        if (!is<Arrow>(data)) throw new Error("Expected arrow");
        return resolve(node, data.annotation);
    }

    private inputs(definition: NodeId): Siblings {
        const data = this.production(definition);
        if (is<Arrow>(data)) return data.parameters;
        if (is<Routine>(data)) return data.parameters.inputs;
        if (is<Constructor>(data)) return data.parameters;
        if (is<FunctionType>(data)) return data.parameters;
        throw new Error("Expected callable");
    }

    parameterCount(definition: NodeId): uint32 { return this.inputs(definition).count; }

    parameter(definition: NodeId, position: uint32): NodeId {
        const inputs = this.inputs(definition);
        if (!isUint32(position) || position >= inputs.count) invalidRange("Invalid parameter");
        return this.child(definition, inputs.first + position);
    }

    result(definition: NodeId): NodeId {
        const data = this.production(definition);
        if (is<Routine>(data)) return data.result.of(definition);
        if (is<FunctionType>(data)) return data.result.of(definition);
        throw new Error("Expected declared result");
    }

    body(definition: NodeId): NodeId {
        const data = this.production(definition);
        if (is<Constructor>(data)) return data.body.of(definition);
        if (is<Routine>(data) && data.body !== null) return data.body.of(definition);
        throw new Error("Expected function");
    }

    tryBody(site: NodeId): NodeId {
        const data = this.production(site);
        if (!is<Protected>(data)) throw new Error("Expected protected statement");
        return data.body.of(site);
    }

    catchClause(site: NodeId): NodeId | null {
        const data = this.production(site);
        if (!is<Protected>(data)) throw new Error("Expected protected statement");
        return resolve(site, data.handler);
    }

    catchBody(site: NodeId): NodeId | null {
        const clause = this.catchClause(site);
        if (clause === null) return null;
        const data = this.production(clause);
        if (!is<Handler>(data)) throw new Error("Expected catch");
        return data.body.of(clause);
    }

    catchParameter(site: NodeId): NodeId | null {
        const clause = this.catchClause(site);
        if (clause === null) return null;
        const data = this.production(clause);
        if (!is<Handler>(data)) throw new Error("Expected catch");
        return resolve(clause, data.parameter);
    }

    finallyBody(site: NodeId): NodeId | null {
        const data = this.production(site);
        if (!is<Protected>(data)) throw new Error("Expected protected statement");
        const clause = resolve(site, data.finalizer);
        return clause === null ? null : this.child(clause, 0);
    }

    functionModifier(definition: NodeId): FunctionModifier | null {
        const data = this.production(definition);
        return is<Routine>(data) ? data.modifiers.suspension : null;
    }

    isGenerator(definition: NodeId): boolean {
        const modifier = this.functionModifier(definition);
        return modifier !== null && modifier.generator;
    }

    isAsync(definition: NodeId): boolean {
        const modifier = this.functionModifier(definition);
        return modifier !== null && !modifier.generator;
    }

    isExported(node: NodeId): boolean {
        const data = this.production(node);
        if (is<Routine>(data)) return data.modifiers.exported;
        if (is<ModuleConstant>(data)) return data.exported;
        if (is<Contract>(data)) return data.exported;
        if (is<TypeAlias>(data)) return data.exported;
        if (is<Field>(data) || is<Constructor>(data)) return false;
        throw new Error("Expected declaration");
    }

    stringValue(node: NodeId): string {
        const file = this.fileOf(node);
        return file.parsed.rows.text(node.position - file.start);
    }

    nameId(node: NodeId): NameId {
        const data = this.production(node);
        if (!is<Identifier>(data)) throw new Error("Expected name");
        return new Id<string>(this.fileOf(node).nameBase + data.name.position);
    }

    spelling(node: NodeId): string {
        const file = this.fileOf(node);
        return file.parsed.rows.words.key(this.nameId(node).position - file.nameBase);
    }
}
