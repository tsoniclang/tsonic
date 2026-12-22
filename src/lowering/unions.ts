import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Widen } from "../core/build.js";
import { Test } from "../core/compute.js";
import { Origin, roleCondition, roleWritten } from "../core/origin.js";
import type { PlaceId, Taken } from "../core/place.js";
import { Slot } from "../core/slot.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindBoolean, kindUnion } from "../types/domains.js";
import { type PassingMode, type TypeId, type TypeRow } from "../types/type-rows.js";
import { truth } from "../types/value.js";
import type { Tested, TypedExpression } from "../typing/expressions.js";
import type { Frame } from "./frame.js";
import { through } from "./places.js";
import { constant } from "./values.js";

// The proof of which arms are possible is in the checked body. Keep the actual source storage type.
export function widen(frame: mut<Frame>, row: TypedExpression, from: TypeId, to: TypeId, value: Taken | null): Taken | null {
    if (value === null || from.same(to) || !frame.targets.kind(to).same(kindUnion)) return value;
    const mode: PassingMode | null = is<Id<Slot>>(value) ? frame.builder.rows.slots.at(value).content : null;
    if (mode !== null && mode.mutable()) throw new Error("Cannot change through a converted union");
    const scope = frame.scope();
    const result = mode === null || mode.owned() ? frame.temporary(to) : frame.builder.loan(to, mode, scope);
    frame.emit(new Origin(row.node, roleWritten), new Widen(result, from, to, value));
    return result;
}

export function test(frame: mut<Frame>, subject: NodeId, check: Tested, place: PlaceId): Taken {
    const logical = frame.targets.primitive(kindBoolean);
    const result = frame.temporary(logical);
    const matched = check.split.matched;
    let arms = new IdList<TypeRow>();
    if (frame.targets.kind(matched).same(kindUnion)) {
        const count = frame.targets.alternativeCount(matched);
        for (let i: uint32 = 0; i < count; i += 1) arms.append(frame.targets.alternative(matched, i));
    } else arms.append(matched);
    const matchedArms = frame.builder.rows.pool.run(arms);
    frame.emit(new Origin(subject, roleCondition), new Test(result, place, matchedArms));
    return result;
}

export function tested(frame: mut<Frame>, subject: NodeId, check: Tested, value: Taken | null): Taken | null {
    if (value === null) return null;
    const known = check.known;
    if (known !== null) {
        const logical = frame.targets.primitive(kindBoolean);
        return constant(frame, logical, truth(known));
    }
    if (!is<Id<Slot>>(value)) throw new Error("Unknown test of a scalar constant");
    const place = through(frame, value);
    return test(frame, subject, check, place);
}
