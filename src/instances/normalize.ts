import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { BodyRows } from "../core/body.js";
import { InterfaceBuild, Widen } from "../core/build.js";
import { Test } from "../core/compute.js";
import { ArmStep, Place, type Step, stepType } from "../core/place.js";
import type { Pool } from "../core/pool.js";
import { Run } from "../core/run.js";
import type { Slot } from "../core/slot.js";
import { Write } from "../core/transfer.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { kindNever, kindUnion } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import type { TypeRow } from "../types/type-rows.js";
import type { Relocation } from "./relocate.js";

// A type parameter can become a union, or coincide with another arm.
export function test(types: Types, map: Relocation, row: Test, pool: mut<Pool>): Test {
    const result = map.matches.lookup(row.result.position, 0);
    if (result === null) throw new Error("Missing closed test");
    const matched = new Id<TypeRow>(result);
    let arms = new IdList<TypeRow>();
    if (types.kind(matched).same(kindUnion)) {
        for (let i: uint32 = 0; i < types.alternativeCount(matched); i += 1) arms.append(types.alternative(matched, i));
    } else if (!types.kind(matched).same(kindNever)) arms.append(matched);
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

// A type parameter can become the interface itself.
export function build(map: Relocation, row: InterfaceBuild, rows: mut<BodyRows>): InterfaceBuild | Write {
    const delivery = map.delivery(row.delivery);
    const value = map.taken(row.value);
    if (delivery !== null) return new InterfaceBuild(row.result, delivery, value, row.access);
    const type = rows.slots.at(row.result).type;
    return new Write(rows.places.add(new Place(row.result, new Run<Step>(0, 0), type)), value);
}
