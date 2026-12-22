import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { BodyRows } from "../core/body.js";
import { Widen } from "../core/build.js";
import { Test } from "../core/compute.js";
import { ArmStep, Place, type Step, stepType } from "../core/place.js";
import type { Pool } from "../core/pool.js";
import { Run } from "../core/run.js";
import type { Slot } from "../core/slot.js";
import { Write } from "../core/transfer.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import { kindUnion } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import type { TypeRow } from "../types/type-rows.js";
import type { Relocation } from "./relocate.js";

// A type parameter can become a union, or coincide with another arm.
export function test(types: Types, map: Relocation, source: Pool, row: Test, pool: mut<Pool>): Test {
    let seen = new PairIndex();
    let arms = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const type = map.type(source.at(row.arms, i));
        const union = types.kind(type).same(kindUnion);
        const count: uint32 = union ? types.alternativeCount(type) : 1;
        for (let j: uint32 = 0; j < count; j += 1) {
            const arm = union ? types.alternative(type, j) : type;
            if (seen.insert(arm.position, 0, 0) === null) arms.append(arm);
        }
    }
    return new Test(row.result, row.place, pool.run(arms));
}

// When the source and projected arm have become the same storage, there is no payload step.
export function place(map: Relocation, row: Place, rows: mut<BodyRows>): Place {
    const root = row.root;
    let parent = is<Id<Slot>>(root) ? rows.slots.at(root).type : null;
    let steps = new IdList<Step>();
    for (let i: uint32 = 0; i < row.steps.count; i += 1) {
        const id = rows.pool.at(row.steps, i);
        const step = rows.steps.at(id);
        if (!is<ArmStep>(step) || parent === null || !parent.same(step.type)) steps.append(id);
        parent = stepType(step);
    }
    const path = steps.count() === row.steps.count ? row.steps : rows.pool.run(steps);
    return new Place(root, path, map.type(row.type));
}

export function widen(map: Relocation, row: Widen, rows: mut<BodyRows>): Widen | Write {
    const from = map.type(row.from);
    const to = map.type(row.to);
    const value = map.taken(row.value);
    if (!from.same(to)) return new Widen(row.result, from, to, value);
    const target = rows.places.add(new Place(row.result, new Run<Step>(0, 0), to));
    return new Write(target, value);
}
