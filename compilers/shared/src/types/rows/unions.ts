import type { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { nextMergeWidth, OrderedPositions } from "../../base/order/order.js";
import { chargeAlternatives, chargeOrdering } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { kindNever, kindVoid } from "../domains/domains.js";
import type { Sequences } from "./sequences.js";
import { Primitive, UnionType, type TypeList, type TypeRow } from "./type-rows.js";

// Pays for the comparisons that put this many rows in order.
export function admitOrdering(count: uint32, reports: mut<Reports>, span: Span): boolean {
    for (let width: uint32 = 1; width < count; width = nextMergeWidth(width, count)) {
        if (!reports.admitWork(chargeOrdering, count, span)) {
            return false;
        }
    }
    return true;
}

// Interned unions are already flat. Reading a member therefore takes either
// one step or one pass over its arms, even for deeply nested source syntax.
export function normalized(
    rows: Arena<TypeRow>,
    sequences: Sequences,
    members: TypeList,
    reports: mut<Reports>,
    span: Span,
): TypeList | null {
    if (reports.stopped()) {
        return null;
    }
    if (members.count() < 2) {
        throw new Error("Expected at least two union members");
    }
    if (!reports.admitWork(chargeAlternatives, members.count(), span)) {
        return null;
    }
    let flat = new IdList<TypeRow>();
    for (let position: uint32 = 0; position < members.count(); position += 1) {
        const type = members.at(position);
        const shape = rows.at(type).shape;
        if (is<UnionType>(shape)) {
            const arms = shape.alternatives;
            if (!reports.admitWork(chargeAlternatives, arms.count, span)) {
                return null;
            }
            for (let index: uint32 = 0; index < arms.count; index += 1) {
                flat.append(sequences.argument(arms, index));
            }
        } else {
            if (is<Primitive>(shape) && shape.domain.same(kindVoid)) {
                throw new Error("Void is not a value type");
            }
            if (!is<Primitive>(shape) || !shape.domain.same(kindNever)) {
                flat.append(type);
            }
        }
    }
    if (flat.count() < 2) {
        return move(flat);
    }
    const count = flat.count();
    if (!admitOrdering(count, reports, span)) {
        return null;
    }
    return distinctArms(flat);
}

export function distinctArms(flat: TypeList): TypeList {
    const order = new OrderedPositions(flat.count(), (left, right) => {
        const first = flat.at(left).position;
        const second = flat.at(right).position;
        return first === second ? 0 : first < second ? -1 : 1;
    });
    let unique = new IdList<TypeRow>();
    for (let index: uint32 = 0; index < order.count(); index += 1) {
        const type = flat.at(order.at(index));
        if (index === 0 || !type.same(unique.at(unique.count() - 1))) {
            unique.append(type);
        }
    }
    return move(unique);
}
