import { legacyFunctionModifier, legacyKind, legacyParameter, legacyParameterCount, legacyReceiver,
    legacyResult, formArrowParameter, formBooleanType, formConstructor, formFunctionType, formGroupedType,
    formMethod, formNeverType, formNullType, formParameter, formReceiverParameter, formRequirement,
    formSignatureInput, formStringType, formTypeApplication, formUndefinedType, formUnionType, formVoidType } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { issueSUSPEND01 } from "../diagnostics/codes.js";
import { kindAbsence, kindBoolean, kindNever, kindSequence, kindString, kindTask, kindUInt32, kindVoid } from "../model/type-kinds.js";
import { conventionRoot, LoanPositions, resultBinding } from "./origins.js";
import type { Bindings } from "../binding/scopes.js";
import type { StaticInput } from "../binding/binding-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { sameTypeId, type TypeId, type TypeDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { mutablePassing, ownedPassing, readPassing, type PassingMode, ParameterList, type TypeList } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import { armPosition, inputPosition, ValueRequirements } from "../types/substitution.js";

export class Annotations {
    private rows: Uint32Vector;
    loans: LoanPositions;
    private conventions: PairIndex;
    private interfaces: PairIndex;

    declareInterface(this: mut<Annotations>, id: DeclarationId, template: TypeId): void {
        this.interfaces.insert(id.position, 0, template.position);
    }

    interfaceType(id: DeclarationId): TypeId | null {
        const index = this.interfaces.lookup(id.position, 0);
        return index === null ? null : new Id<TypeDomain>(index);
    }

    constructor(nodes: uint32) {
        this.loans = new LoanPositions();
        this.conventions = new PairIndex();
        this.interfaces = new PairIndex();
        this.rows = new Uint32Vector(nodes);
        this.rows.reserve(nodes);
        for (let index: uint32 = 0; index < nodes; index += 1) this.rows.append(0);
    }

    assign(this: mut<Annotations>, node: NodeId, type: TypeId): void {
        if (this.rows.at(node.position) !== 0) throw new Error("Duplicate annotation decision");
        this.rows.replace(node.position, type.position + 1);
    }

    private binderDomain(types: Types, binder: NodeId): TypeId | null {
        const formal = this.get(binder);
        return formal === null ? null : types.staticDomain(formal);
    }

    inputDomain(types: mut<Types>, input: StaticInput): TypeId | null {
        return input.binder === null ? types.primitive(kindUInt32) : this.binderDomain(types, input.binder);
    }

    matchesInputDomain(types: Types, input: StaticInput, domain: TypeId): boolean {
        return input.binder === null ? types.kind(domain).same(kindUInt32) : sameTypeId(this.binderDomain(types, input.binder), domain);
    }

    forget(this: mut<Annotations>, start: uint32, end: uint32): void {
        for (let position = start; position < end; position += 1) this.rows.replace(position, 0);
    }

    authorize(this: mut<Annotations>, syntax: Syntax, bindings: Bindings, parameter: NodeId): void {
        const application = inputRoot(syntax, parameter);
        if (!legacyKind(syntax, application).same(formTypeApplication)) return;
        const head = syntax.child(application, 0);
        const binding = bindings.coreType(head);
        if (binding === null) return;
        if (binding.isMutableAccess() || binding.isOwnedAccess()) {
            this.conventions.insert(application.position, binding.isMutableAccess() ? 0 : 1, parameter.position);
        }
    }

    permits(application: NodeId, exclusive: boolean): boolean {
        return this.conventions.lookup(application.position, exclusive ? 0 : 1) !== null;
    }

    access(syntax: Syntax, parameter: NodeId): PassingMode {
        const application = inputRoot(syntax, parameter);
        const mutable = this.conventions.lookup(application.position, 0);
        if (mutable !== null && mutable === parameter.position) return mutablePassing;
        const consumed = this.conventions.lookup(application.position, 1);
        if (consumed !== null && consumed === parameter.position) return ownedPassing;
        return readPassing;
    }

    receiverAccess(syntax: Syntax, definition: NodeId): PassingMode {
        if (!legacyKind(syntax, definition).same(formMethod) && !legacyKind(syntax, definition).same(formRequirement)) {
            throw new Error("Not an instance method");
        }
        const receiver = legacyReceiver(syntax, definition);
        return receiver === null ? readPassing : this.access(syntax, receiver);
    }

    get(node: NodeId): TypeId | null {
        const row = this.rows.at(node.position);
        return row === 0 ? null : new Id<TypeDomain>(row - 1);
    }
}

function inputRoot(syntax: Syntax, parameter: NodeId): NodeId {
    return conventionRoot(syntax, syntax.child(parameter, 1));
}

export function callable(syntax: Syntax, bindings: Bindings, node: NodeId, types: mut<Types>, annotations: Annotations,
    reports: mut<Reports>, owner: DeclarationId | null): TypeId | null {
    const result = legacyKind(syntax, node).same(formConstructor) ? types.primitive(kindVoid) : annotations.get(legacyResult(syntax, node));
    if (result === null) return null;
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, node); slot += 1) {
        const parameter = legacyParameter(syntax, node, slot);
        const type = annotations.get(parameter);
        if (type === null) return null;
        items.append(type, annotations.access(syntax, parameter));
    }
    const receiver = legacyKind(syntax, node).same(formMethod) || legacyKind(syntax, node).same(formRequirement)
        ? annotations.receiverAccess(syntax, node) : null;
    const binding = resultBinding(syntax, bindings, types, annotations.loans, node, receiver, items, result, owner, reports);
    if (binding === null) return null;
    const modifier = legacyFunctionModifier(syntax, node);
    if (modifier !== null) {
        const expected = !modifier.generator ? kindTask : kindSequence;
        if (!types.kind(result).same(expected) || binding.index() !== types.ownedBinding().index()) {
            reports.report(Finding.plain(issueSUSPEND01, syntax.span(legacyResult(syntax, node)), modifier.span));
            return null;
        }
        if (modifier.generator) {
            for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, node); slot += 1) {
                const input = legacyParameter(syntax, node, slot);
                if (!annotations.access(syntax, input).owned()) {
                    reports.report(Finding.plain(issueSUSPEND01, syntax.span(input), modifier.span));
                    return null;
                }
            }
        }
    }
    return types.callable(items, result, binding);
}

function union(syntax: Syntax, node: NodeId, types: mut<Types>, annotations: Annotations,
    items: mut<TypeList>, requirements: mut<ValueRequirements>, reports: mut<Reports>): TypeId | null {
    items.clear();
    for (let arm: uint32 = 0; arm < syntax.childCount(node); arm += 1) {
        const member = syntax.child(node, arm);
        const type = annotations.get(member);
        if (type === null) continue;
        if (requirements.value(types, type, armPosition, reports, syntax.span(member))) items.append(type);
        if (reports.stopped()) return null;
    }
    if (items.count() !== syntax.childCount(node)) return null;
    return items.count() === 1 ? items.at(0) : types.union(items, reports, syntax.span(node));
}

export function resolve(syntax: Syntax, bindings: Bindings, node: NodeId, types: mut<Types>, annotations: mut<Annotations>,
    items: mut<TypeList>, requirements: mut<ValueRequirements>, reports: mut<Reports>): TypeId | null {
    const kind = legacyKind(syntax, node);
    if (kind.same(formVoidType)) return types.primitive(kindVoid);
    if (kind.same(formBooleanType)) return types.primitive(kindBoolean);
    if (kind.same(formStringType)) return types.primitive(kindString);
    if (kind.same(formNeverType)) return types.primitive(kindNever);
    if (kind.same(formNullType) || kind.same(formUndefinedType)) return types.primitive(kindAbsence);
    if (kind.same(formGroupedType)) return annotations.get(syntax.child(node, 0));
    if (kind.same(formReceiverParameter) || kind.same(formArrowParameter) || kind.same(formParameter) || kind.same(formSignatureInput)) {
        const annotation = syntax.child(node, 1);
        const type = annotations.get(annotation);
        if (type === null) return null;
        if (!requirements.value(types, type, inputPosition, reports, syntax.span(annotation))) return null;
        annotations.assign(syntax.child(node, 0), type);
        return type;
    }
    if (kind.same(formFunctionType)) return callable(syntax, bindings, node, types, annotations, reports, null);
    if (kind.same(formUnionType)) return union(syntax, node, types, annotations, items, requirements, reports);
    throw new Error("Unexpected type syntax");
}
