import { type BoundFamily, Receiver, RequiredOperator, requiredMembers } from "../inference/interfaces.js";
import {
    issueBODY05,
    issueDROP02,
    issueFIELD02,
    issueLINK10,
    issueTEXT01,
    issueCALL05,
    issueSIG03,
} from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, pointed, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    Family,
    BinderValue,
    firstSource,
    LocalValue,
    ParameterValue,
    type ValueBinding,
} from "../../names/declarations/symbol.js";
import { domainUInt8, domainUInt16, domainUInt32 } from "../../names/declarations/standard.js";
import { is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { FieldHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindChar, kindInterface, kindNominal, kindRecord, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, Projection, type TypedExpression, View } from "../rows/expressions.js";
import { FieldAt, Rights } from "../rows/field-rows.js";
import { lacks, unasked, unknownName } from "../places/missing.js";
import { leftOutMember } from "../inference/overloads.js";
import { rights } from "../places/places.js";
import { offered } from "../rows/offers.js";
import { sharedField, WrittenField } from "../places/shared-fields.js";
import { property, ResourceMember } from "../resources/resources.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { slotDeref, slotDerefMut, slotIndex, slotIndexMut } from "../../syntax/tokens/operators.js";

function knownCode(
    context: Context,
    rows: mut<TypedRows>,
    site: NodeId,
    code: Scalar,
    name: string,
): ExpressionId | null {
    if ((name === "code8" && code.bits.word3 > 127) || (name === "code16" && code.bits.word3 > 65535)) {
        return null;
    }
    const domain = name === "code8" ? domainUInt8 : name === "code16" ? domainUInt16 : domainUInt32;
    const value = Scalar.number(domain, code.bits);
    return rows.expression(site, context.headers.types().existingPrimitive(value.kind), value);
}

// Whether the body belongs to the class.
function within(context: Context, owner: DeclarationId): boolean {
    const parent = context.bindings.parent(context.declaration);
    return parent !== null && parent.same(owner);
}

// The members that share the name of this one and that the body can use. Null with a finding if there are none. `name` is
// where they are used.
export function usable(context: Context, id: DeclarationId, name: NodeId, reports: mut<Reports>): Family | null {
    const bindings: borrow<Bindings> = context.bindings;
    const owner = bindings.parent(id);
    const family = owner !== null && within(context, owner) ? bindings.siblings(id) : bindings.openSiblings(id);
    if (family === null) {
        const syntax = bindings.syntax();
        reports.report(Finding.plain(issueFIELD02, syntax.span(name), syntax.span(bindings.nameNode(id))));
    }
    return family;
}

// `receiver` is the type of the value. Null if the name of the class stands there.
export function member(
    context: Context,
    owner: DeclarationId | null,
    name: NodeId,
    receiver: TypeId | null,
    reports: mut<Reports>,
): Family | null {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const id =
        owner === null
            ? null
            : receiver === null
              ? bindings.staticMember(owner, name)
              : bindings.instanceMember(owner, name);
    if (id === null || owner === null) {
        const missing = owner === null ? null : leftOutMember(bindings, owner, spelling(syntax, name));
        if (missing !== null) {
            const omission = syntax.items.omission(missing);
            reports.report(Finding.unavailable(issueLINK10, syntax.span(name), omission.name, omission.reason));
            return null;
        }
        const later = owner === null ? null : unasked(syntax, bindings.nameNode(owner), name);
        if (later !== null) {
            reports.report(move(later));
            return null;
        }
        const related = owner === null ? null : syntax.span(bindings.nameNode(owner));
        reports.report(
            receiver === null ? unknownName(syntax, name, related) : lacks(context, receiver, name, related),
        );
        return null;
    }
    const related = syntax.span(bindings.nameNode(id));
    if (bindings.hasDropDecorator(id)) {
        reports.report(Finding.plain(issueDROP02, syntax.span(name), related));
        return null;
    }
    return usable(context, id, name, reports);
}

export function instanceMember(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): Family | null {
    const types = context.headers.types();
    const kind = types.kind(type);
    const owner = kind.same(kindNominal) || kind.same(kindInterface) ? types.nominalOwner(type) : null;
    return member(context, owner, name, type, reports);
}

// Whether the value is a record with this field.
export function inRecord(types: Types, type: TypeId, name: string): boolean {
    return types.kind(type).same(kindRecord) && types.fieldPosition(type, name) !== null;
}

function around(context: Context, rows: TypedRows, value: TypedExpression): Rights {
    const whole = rights(context, rows, value);
    const form = value.meaning;
    return is<View>(form) && form.payload ? new Rights(whole.site, whole.content, whole.writable, false) : whole;
}

// Part 26 §4. Select the written projection only, without looking at members of its result.
export class Projector implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly index: boolean;
    readonly changing: boolean;

    constructor(node: NodeId, index: boolean, changing: boolean) {
        this.node = node;
        this.index = index;
        this.changing = changing;
    }

    family(
        context: mut<Context>,
        rows: mut<TypedRows>,
        base: Receiver,
        reports: mut<Reports>,
    ): Family | BoundFamily | null {
        const key = this.index ? (this.changing ? slotIndexMut : slotIndex) : this.changing ? slotDerefMut : slotDeref;
        const types = context.headers.types();
        const kind = types.kind(base.type);
        if (kind.same(kindVariable)) {
            return requiredMembers(context, base, new RequiredOperator(this.node, key), rows, reports);
        }
        if (!kind.same(kindNominal) && !kind.same(kindInterface)) {
            return null;
        }
        return context.bindings.operatorFamily(types.nominalOwner(base.type), key);
    }
}

export class SelectField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    readonly changing: boolean;

    constructor(node: NodeId, name: NodeId, changing: boolean) {
        this.changing = changing;
        this.node = node;
        this.name = name;
    }

    select(
        context: mut<Context>,
        rows: mut<TypedRows>,
        base: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(base);
        if (is<Faulty>(value.meaning)) {
            return null;
        }
        const label = spelling(context.bindings.syntax(), this.name);
        const path = this.name.same(this.node) ? pointed(label) : null;
        const written = path === null ? label : path.name;
        const types = context.headers.types();
        const kind = types.kind(value.type);
        if ((written === "code" || written === "code8" || written === "code16") && kind.same(kindChar)) {
            const known = rows.known.constant(rows.expressions, base);
            if (is<Scalar>(known)) {
                const result = knownCode(context, rows, this.node, known, written);
                if (result === null) {
                    reports.report(Finding.plain(issueTEXT01, context.bindings.syntax().span(this.name), null));
                }
                return result;
            }
        }
        const offer = offered(types, value.type, written);
        if (offer !== null && offer.property) {
            return property(context, rows, this.node, new ResourceMember(offer, base), reports);
        }
        if (offer !== null) {
            const site = context.bindings.syntax().span(this.name);
            reports.report(Finding.expected(issueBODY05, site, null, "Callable"));
            return null;
        }
        const position = types.kind(value.type).same(kindRecord) ? types.fieldPosition(value.type, written) : null;
        if (position !== null) {
            const access = around(context, rows, value);
            const type = types.argument(value.type, position);
            const own = access.project(access.site, types.fieldAccess(value.type, position), false);
            const at = new FieldAt(null, position, rows.places.field(written));
            return rows.expression(this.node, type, new Projection(base, at, null, own));
        }
        const canRequire = !kind.same(kindNominal) && !kind.same(kindInterface) && types.open(value.type);
        const shared = sharedField(context, rows, new WrittenField(this.node, this.name), base, reports);
        if (shared !== null || reports.stopped()) {
            return shared;
        }
        if (canRequire) {
            const bound = requiredMembers(context, new Receiver(base, value.type, null), this.name, rows, reports);
            if (bound !== null) {
                const requirement = bound.at(rows.requirements, 0).requirement;
                const syntax = context.bindings.syntax();
                const declaration =
                    requirement === null ? null : syntax.span(context.bindings.nameNode(requirement.member));
                reports.report(Finding.expected(issueBODY05, syntax.span(this.name), declaration, "Callable"));
                return null;
            }
            if (reports.stopped()) {
                return null;
            }
        }
        const family = instanceMember(context, value.type, this.name, reports);
        if (family === null) {
            return null;
        }
        const field = family.first;
        const bindings: borrow<Bindings> = context.bindings;
        const syntax = bindings.syntax();
        const site = bindings.nameNode(field);
        const header = context.headers.at(field);
        if (!is<FieldHeader>(header)) {
            reports.report(Finding.expected(issueBODY05, syntax.span(this.name), syntax.span(site), "Callable"));
            return null;
        }
        const type = context.headers.resolveComponent(context.bindings, value.type, field, syntax.span(site), reports);
        if (type === null) {
            return null;
        }
        const access = around(context, rows, value).project(site, new PassingMode(header.access), header.frozen);
        const slot = bindings.fieldPosition(header.owner, field);
        const at = new FieldAt(field, slot, rows.places.field(written));
        return rows.expression(this.node, type, new Projection(base, at, null, access));
    }
}

// The name that a value was declared with, for what can only be called or constructed in another way.
export function valueSite(context: Context, rows: TypedRows, value: ValueBinding): Span | null {
    const syntax = context.bindings.syntax();
    const owner = firstSource(value);
    if (owner !== null) {
        return syntax.span(context.bindings.nameNode(owner));
    }
    if (is<BinderValue>(value)) {
        return syntax.span(syntax.child(value.site, 0));
    }
    if (is<LocalValue>(value)) {
        return syntax.span(syntax.child(value.site, 0));
    }
    const local = is<ParameterValue>(value) ? rows.locals.resolve(value) : null;
    return local === null ? null : syntax.span(syntax.child(rows.locals.at(local).site, 0));
}

// The other names of the core are types, or are only meant for `new`.
export function callableCore(value: CoreDeclaration): boolean {
    return (
        value.isComptimeOperation() ||
        value.isBase() ||
        value.isTextRead() ||
        value.isBooleanRead() ||
        value.isPatternOperation() ||
        value.isMoveOperation() ||
        value.isScalar() ||
        value.isCharacter()
    );
}

// Whether the class behind `new` has as many type arguments as it needs.
export function constructorArity(syntax: Syntax, target: NodeId, expected: uint32, reports: mut<Reports>): boolean {
    const count = syntax.childCount(target) - 1;
    if (count === expected) {
        return true;
    }
    reports.report(Finding.difference(issueSIG03, syntax.span(target), null, expected, count));
    return false;
}

// Nothing says how the platform makes a value of this class.
export function notMade(context: Context, owner: DeclarationId, name: NodeId): Finding {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const site = syntax.span(name);
    const missing = leftOutMember(bindings, owner, "constructor");
    if (missing === null) {
        return Finding.expectedName(
            issueCALL05,
            site,
            syntax.span(bindings.nameNode(owner)),
            "Constructor",
            spelling(syntax, name),
        );
    }
    const omission = syntax.items.omission(missing);
    return Finding.unavailable(issueLINK10, site, omission.name, omission.reason);
}

// A declared member shadows a module receiver even if the call to that member will be refused.
export function receiverFunction(context: Context, type: TypeId, memberSite: NodeId, name: NodeId): Family | null {
    const bindings: borrow<Bindings> = context.bindings;
    const family = bindings.receiverBinding(memberSite);
    if (family === null) {
        return null;
    }
    const types = context.headers.types();
    const kind = types.kind(type);
    if (kind.same(kindNominal) || kind.same(kindInterface)) {
        const owner = types.nominalOwner(type);
        if (bindings.instanceMember(owner, name) !== null) {
            return null;
        }
        const key = spelling(bindings.syntax(), name);
        if (leftOutMember(bindings, owner, key) !== null) {
            return null;
        }
        if (key === "value" && bindings.operatorFamily(owner, slotDeref) !== null) {
            return null;
        }
    }
    return family;
}
