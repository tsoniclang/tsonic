import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type borrow, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { subjectType, subjectOf, subjectScope, type Subject } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import { Fields, Together, Either, conditionTerms, type TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { ShapeField, shapeField } from "./shapes.js";

// A requirement gives a read right, never a physical field index.
function projected(types: Types, predicate: TypeId, name: string): TypeId | null {
    const shape = types.at(predicate).shape;
    if (is<Fields>(shape)) {
        const position = types.fieldPosition(shape.record, name);
        return position === null ? null : types.argument(shape.record, position);
    }
    if (!is<Together | Either>(shape)) {
        return null;
    }
    const every = is<Either>(shape);
    const terms = conditionTerms(shape);
    let found: TypeId | null = null;
    for (let i: uint32 = 0; i < terms.count; i += 1) {
        const part = projected(types, types.argument(terms, i), name);
        if (part === null) {
            if (every) {
                return null;
            }
        } else if (found !== null && !found.same(part)) {
            return null;
        } else {
            found = part;
        }
    }
    return found;
}

function single(bindings: Bindings, headers: Headers, subject: Subject, name: string): ShapeField | null {
    const type = subjectType(subject);
    const field = shapeField(bindings, headers, type, name);
    if (field !== null) {
        return field;
    }
    const types: borrow<Types> = headers.types();
    const facts = types.bounds.conditions(subject);
    let result: TypeId | null = null;
    for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
        const part = projected(types, rowAt(facts, i).predicate, name);
        if (part === null) {
            continue;
        }
        if (result !== null && !result.same(part)) {
            return null;
        }
        result = part;
    }
    return result === null ? null : new ShapeField(null, result);
}

// Read a single field on every arm under this subject's assumptions. Preserve
// its physical position only for a single concrete receiver. Use the same projection
// for field access, a record obligation and a capture from a record pattern.
export function fieldOn(bindings: Bindings, headers: Headers, subject: Subject, name: string): ShapeField | null {
    const types: borrow<Types> = headers.types();
    const type = subjectType(subject);
    const count = types.memberCount(type);
    if (count === 1) {
        return single(bindings, headers, subject, name);
    }
    let found: ShapeField | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const member = subjectOf(subjectScope(subject), types.member(type, i));
        const field = single(bindings, headers, member, name);
        if (field === null || (found !== null && !field.type.same(found.type))) {
            return null;
        }
        found = field;
    }
    return found === null ? null : new ShapeField(null, found.type);
}

export function meetsFields(bindings: Bindings, headers: Headers, subject: Subject, record: TypeId): boolean {
    const types: borrow<Types> = headers.types();
    for (let i: uint32 = 0; i < types.recordNames(record).count; i += 1) {
        const field = fieldOn(bindings, headers, subject, types.fieldName(record, i));
        if (field === null || !field.type.same(types.argument(record, i))) {
            return false;
        }
    }
    return true;
}
