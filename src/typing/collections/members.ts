import { issueBODY05, issueDROP02, issueFIELD02, issueLINK10, issueTEXT01,
    issueMAP02 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, pointed, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { ClassValue, Family } from "../../names/declarations/symbol.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { FieldHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { kindInterface, kindNominal, kindRecord, kindString, kindUInt32, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { ownedPassing, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, Projection, type TypedExpression, View, Read } from "../rows/expressions.js";
import { FieldAt, Rights } from "../rows/field-rows.js";
import { faulty } from "../places/findings.js";
import type { LocalId } from "../rows/locals.js";
import { lacks, unasked, unknownName } from "../places/missing.js";
import { leftOutMember } from "../inference/overloads.js";
import { rights } from "../places/places.js";
import { offered } from "../rows/offers.js";
import { sharedField, WrittenField } from "../places/shared-fields.js";
import { hasPayload, payload, property, ResourceMember } from "../resources/resources.js";

// The number of the only character of a text that is known here.
function characterOf(context: Context, rows: TypedRows, name: NodeId, base: ExpressionId, reports: mut<Reports>): Scalar | null {
    const text = rows.known.constant(rows.expressions, base);
    const code = is<string>(text) ? scalarAt(text, 0) : null;
    if (is<string>(text) && code !== null && unitLength(text) === unitWidth(code)) {
        return Scalar.number(domainUInt32, new NumericBits(0, code));
    }
    reports.report(Finding.plain(issueTEXT01, context.bindings.syntax().span(name), null));
    return null;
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

// Reports a name behind a class that the class does not have. `base` stands before the point.
export function missingShared(context: Context, base: NodeId, name: NodeId, reports: mut<Reports>): boolean {
    const bindings: borrow<Bindings> = context.bindings;
    const value = bindings.named(base) ? bindings.value(base) : null;
    if (!is<ClassValue>(value) || bindings.staticMember(value.owner, name) !== null) return false;
    member(context, value.owner, name, null, reports);
    return true;
}

// `receiver` is the type of the value. Null if the name of the class stands there.
export function member(context: Context, owner: DeclarationId | null, name: NodeId, receiver: TypeId | null,
    reports: mut<Reports>): Family | null {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const id = owner === null ? null : receiver === null ? bindings.staticMember(owner, name) : bindings.instanceMember(owner, name);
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
        reports.report(receiver === null ? unknownName(syntax, name, related) : lacks(context, receiver, name, related));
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
    if (types.kind(type).same(kindVariable)) {
        const count = context.headers.claimCount(type);
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(name))) return null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const claim = context.headers.claim(type, i);
            const required = context.bindings.instanceMember(claim.environment.owner, name);
            if (required !== null) return Family.single(required);
        }
    }
    const kind = types.kind(type);
    const owner = kind.same(kindNominal) || kind.same(kindInterface) ? types.nominalOwner(type) : null;
    return member(context, owner, name, type, reports);
}

// Whether the value is a record with this field.
export function inRecord(types: Types, type: TypeId, name: string): boolean {
    return types.kind(type).same(kindRecord) && types.fieldPosition(type, name) !== null;
}

function missingPart(context: Context, rows: mut<TypedRows>, node: NodeId, key: LocalId, reports: mut<Reports>): ExpressionId {
    const syntax = context.bindings.syntax();
    reports.report(Finding.plain(issueMAP02, syntax.span(node), syntax.span(rows.locals.at(key).site)));
    return faulty(context, rows, node);
}

// The name of an entry is only good in front of one of its two members. `base` is the receiver of the member that is read.
export function entryName(context: Context, rows: mut<TypedRows>, id: ExpressionId, base: NodeId | null,
    reports: mut<Reports>): ExpressionId {
    const value: TypedExpression = rows.expressions.at(id);
    const form = value.meaning;
    if (!is<Read>(form) || rows.locals.valueOf(form.local) === null || (base !== null && base.same(value.node))) return id;
    return missingPart(context, rows, value.node, form.local, reports);
}

// What the value around a field allows. A union has one state, so a part of its payload cannot leave a hole.
function around(context: Context, rows: TypedRows, value: TypedExpression): Rights {
    const whole = rights(context, rows, value);
    const form = value.meaning;
    return is<View>(form) && form.payload ? new Rights(whole.site, whole.content, whole.writable, false) : whole;
}

export class SelectField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    constructor(node: NodeId, name: NodeId) {
        this.node = node;
        this.name = name;
    }

    // The bare name and entry.key read the same local. Only the name still needs a part.
    entry(context: Context, rows: mut<TypedRows>, base: TypedExpression, written: string, reports: mut<Reports>): ExpressionId | null {
        const form = base.meaning;
        if (!is<Read>(form)) return null;
        const value = rows.locals.valueOf(form.local);
        if (value === null || !is<Identifier>(context.bindings.syntax().production(base.node))) return null;
        const half = written === "key" ? form.local : written === "value" ? value : null;
        if (half === null) return missingPart(context, rows, base.node, form.local, reports);
        const type = rows.locals.at(half).type;
        return rows.expression(this.node, type, new Read(half));
    }

    select(context: mut<Context>, rows: mut<TypedRows>, base: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(base);
        if (is<Faulty>(value.meaning)) return null;
        const label = spelling(context.bindings.syntax(), this.name);
        const path = this.name.same(this.node) ? pointed(label) : null;
        const written = path === null ? label : path.name;
        const part = this.entry(context, rows, value, written, reports);
        if (part !== null) return part;
        const types = context.headers.types();
        if (hasPayload(types, value.type, written)) return payload(context, rows, this.node, this.name, base);
        if (written === "code" && types.kind(value.type).same(kindString)) {
            const code = characterOf(context, rows, this.name, base, reports);
            return code === null ? null : rows.expression(this.node, types.existingPrimitive(kindUInt32), code);
        }
        const offer = offered(types, value.type, written);
        if (offer !== null && offer.property) return property(context, rows, this.node, new ResourceMember(offer, base), reports);
        if (offer !== null) {
            const site = context.bindings.syntax().span(this.name);
            reports.report(Finding.expected(issueBODY05, site, null, "Callable"));
            return null;
        }
        const position = types.kind(value.type).same(kindRecord) ? types.fieldPosition(value.type, written) : null;
        if (position !== null) {
            const access = around(context, rows, value);
            const type = types.argument(value.type, position);
            const own = access.project(access.site, ownedPassing, false);
            const at = new FieldAt(null, position, rows.places.field(written));
            return rows.expression(this.node, type, new Projection(base, at, null, own));
        }
        const shared = sharedField(context, rows, new WrittenField(this.node, this.name), base, reports);
        if (shared !== null || reports.stopped()) return shared;
        const family = instanceMember(context, value.type, this.name, reports);
        if (family === null) return null;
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
        if (type === null) return null;
        const access = around(context, rows, value).project(site, new PassingMode(header.access), header.frozen);
        const slot = bindings.fieldPosition(header.owner, field);
        const at = new FieldAt(field, slot, rows.places.field(written));
        return rows.expression(this.node, type, new Projection(base, at, null, access));
    }
}
