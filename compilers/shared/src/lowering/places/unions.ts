import { type Point, Convert as ConvertPhase, Observe as ObservePhase } from "../../core/bodies/structure.js";
import { Cast } from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Widen } from "../../core/operations/build.js";
import { Not, Test } from "../../core/operations/compute.js";
import { Origin, roleCondition, roleWritten } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot } from "../../core/storage/slot.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { kindBoolean, kindUnion } from "../../types/domains/domains.js";
import { ownedPassing, type PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { truth } from "../../types/domains/value.js";
import type { Tested, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { through } from "./places.js";
import { Viewed, constant, install } from "../values/values.js";

export function converts(frame: Frame, from: TypeId, to: TypeId): boolean {
    return !from.same(to) && (frame.targets.kind(to).same(kindUnion) || frame.targets.convertsContract(from, to));
}

// The proof of which arms are possible is in the checked body. Keep the actual source storage type.
export function widen(
    frame: mut<Frame>,
    row: TypedExpression,
    from: TypeId,
    to: TypeId,
    value: Taken | null,
): Taken | null {
    if (value === null || !converts(frame, from, to)) {
        return value;
    }
    return conversion(frame, row, from, to, value).slot;
}

export function widenInput(
    frame: mut<Frame>,
    row: TypedExpression,
    from: TypeId,
    to: TypeId,
    value: Taken | null,
): Taken | null {
    if (value === null || !converts(frame, from, to)) {
        return value;
    }
    const result = conversion(frame, row, from, to, value);
    frame.occurrences.convert(result.at);
    return result.slot;
}

export function widenArm(frame: mut<Frame>, row: TypedExpression, to: TypeId, value: Taken | null): Taken | null {
    if (value === null || !converts(frame, row.type, to)) {
        return value;
    }
    frame.occurrences.wrap(frame.builder, new Origin(row.node, roleWritten), to);
    const result = conversion(frame, row, row.type, to, value);
    const child = frame.occurrences.child(result.at);
    const mode = frame.builder.rows.slots.at(result.slot).content;
    frame.occurrences.endExpression(frame.builder, new Cast<Child>(child, null, null), mode, null);
    return result.slot;
}

function conversion(frame: mut<Frame>, row: TypedExpression, from: TypeId, to: TypeId, value: Taken): Viewed {
    const at = frame.builder.point(new ConvertPhase());
    const mode: PassingMode = is<Id<Slot>>(value) ? frame.builder.rows.slots.at(value).content : ownedPassing;
    if (mode.mutable()) {
        throw new Error("Cannot change through a converted value");
    }
    const scope = frame.scope();
    const result = mode.owned() ? frame.temporary(to) : frame.builder.loan(to, mode, scope, null);
    frame.emitAt(new Origin(row.node, roleWritten), new Widen(result, from, to, value), at);
    return new Viewed(result, at);
}

export function test(
    frame: mut<Frame>,
    subject: TypedExpression,
    check: Tested,
    place: PlaceId,
    observation: Point,
): Taken {
    const logical = frame.targets.primitive(kindBoolean);
    const result = frame.temporary(logical);
    const source = frame.builder.rows.places.at(place).type;
    const deferred = frame.targets.open(source) || frame.targets.open(check.question.pattern);
    const matched = deferred ? check.question.pattern : check.split.matched;
    const test = deferred ? check.question.predicate : null;
    let arms = new IdList<TypeRow>();
    // An open condition selects its arms during specialization.
    if (test === null) {
        if (frame.targets.kind(matched).same(kindUnion)) {
            const count = frame.targets.alternativeCount(matched);
            for (let i: uint32 = 0; i < count; i += 1) {
                arms.append(frame.targets.alternative(matched, i));
            }
        } else {
            arms.append(matched);
        }
    }
    const matchedArms = frame.builder.rows.pool.run(arms);
    const origin = new Origin(subject.node, roleCondition);
    frame.emitAt(
        origin,
        new Test(result, place, matchedArms, test === null ? null : test.predicate, subject.type),
        observation,
    );
    if (!deferred || !check.question.retain) {
        return result;
    }
    const present = frame.temporary(logical);
    const absent = frame.builder.place(result);
    frame.emit(origin, new Not(present, absent), new ObservePhase());
    return present;
}

export function tested(frame: mut<Frame>, subject: TypedExpression, check: Tested, value: Taken | null): Taken | null {
    if (value === null) {
        return null;
    }
    const known = check.known;
    if (known !== null) {
        const logical = frame.targets.primitive(kindBoolean);
        return constant(frame, logical, truth(known));
    }
    if (is<Id<Slot>>(value)) {
        const source = through(frame, value);
        const observation = frame.builder.point(new ObservePhase());
        return test(frame, subject, check, source, observation);
    }
    const slot = frame.temporary(subject.type);
    install(frame, new Origin(subject.node, roleWritten), slot, value);
    const place = frame.builder.place(slot);
    const observation = frame.builder.point(new ObservePhase());
    return test(frame, subject, check, place, observation);
}
