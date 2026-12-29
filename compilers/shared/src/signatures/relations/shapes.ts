import { IdList } from "../../base/identity/list.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { Field } from "../../syntax/nodes/declaration.js";
import { kindNominal, kindRecord, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { FieldHeader } from "../types/publication.js";

export class ShapeField implements ImplicitlyCopyable {
    // Among the fields of the class or the record. Null for a type parameter, where only an instance knows it.
    readonly position: uint32 | null;
    readonly type: TypeId;

    constructor(position: uint32 | null, type: TypeId) {
        this.position = position;
        this.type = type;
    }
}

// A field that others can read and that holds a value. A field with a loan is no part of a shape.
function offered(bindings: Bindings, headers: Headers, field: DeclarationId): boolean {
    const declaration = bindings.syntax().production(bindings.definition(field));
    const header = headers.at(field);
    return is<Field>(declaration) && !declaration.restricted && is<FieldHeader>(header) && header.access.value();
}

// Forms the types of all public fields of the members, so that the questions below have an answer. False if a limit stops it
// or a type cannot be formed.
export function prepareShape(
    bindings: Bindings,
    headers: mut<Headers>,
    type: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const count = headers.types().memberCount(type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = headers.types().member(type, position);
        if (!headers.types().kind(member).same(kindNominal)) {
            continue;
        }
        const owner = headers.types().nominalOwner(member);
        const width = bindings.fieldCount(owner);
        if (!reports.admitWork(chargePublication, width, site)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < width; slot += 1) {
            const field = bindings.fieldAt(owner, slot);
            if (
                offered(bindings, headers, field) &&
                headers.resolveComponent(bindings, member, field, site, reports) === null
            ) {
                return false;
            }
        }
    }
    return true;
}

// The public field with this name. Null if the type has none. A union has none itself, only its members have.
export function shapeField(bindings: Bindings, headers: Headers, type: TypeId, name: string): ShapeField | null {
    const types: borrow<Types> = headers.types();
    if (types.kind(type).same(kindRecord)) {
        const position = types.fieldPosition(type, name);
        return position === null ? null : new ShapeField(position, types.argument(type, position));
    }
    if (types.kind(type).same(kindVariable)) {
        const variable = types.variable(type);
        const bound = types.bounds.shape(variable.declaration, variable.position);
        const position = bound === null ? null : types.fieldPosition(bound, name);
        return bound === null || position === null ? null : new ShapeField(null, types.argument(bound, position));
    }
    if (!types.kind(type).same(kindNominal)) {
        return null;
    }
    const owner = types.nominalOwner(type);
    for (let position: uint32 = 0; position < bindings.fieldCount(owner); position += 1) {
        const field = bindings.fieldAt(owner, position);
        if (spelling(bindings.syntax(), bindings.nameNode(field)) !== name) {
            continue;
        }
        if (!offered(bindings, headers, field)) {
            return null;
        }
        const component = headers.component(type, field);
        if (component === null) {
            throw new Error("The fields of the type were not prepared");
        }
        return new ShapeField(position, component);
    }
    return null;
}

// Whether the type has all fields of the record type, with exactly these types.
export function hasShape(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): boolean {
    const types: borrow<Types> = headers.types();
    if (type.same(shape)) {
        return true;
    }
    for (let position: uint32 = 0; position < types.recordNames(shape).count; position += 1) {
        const field = shapeField(bindings, headers, type, types.fieldName(shape, position));
        if (field === null || !field.type.same(types.argument(shape, position))) {
            return false;
        }
    }
    return true;
}

// Whether a value of the type has the fields in any case: each member of a union has the shape.
export function membersHaveShape(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): boolean {
    const count = headers.types().memberCount(type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = headers.types().member(type, position);
        if (!hasShape(bindings, headers, member, shape)) {
            return false;
        }
    }
    return true;
}

// The members of the type that have the shape, in their order.
export function membersWithShape(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): IdList<TypeRow> {
    let found = new IdList<TypeRow>();
    const count = headers.types().memberCount(type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = headers.types().member(type, position);
        if (hasShape(bindings, headers, member, shape)) {
            found.append(member);
        }
    }
    return move(found);
}
