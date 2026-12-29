import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import type { BodyRows } from "../core/bodies/body.js";
import { InterfaceBuild, Widen } from "../core/operations/build.js";
import { Test } from "../core/operations/compute.js";
import { ArmStep, Place, SharedStep, type Step, stepType } from "../core/storage/place.js";
import { Run, type BodyPool } from "../core/storage/run.js";
import type { Slot } from "../core/storage/slot.js";
import { Write } from "../core/operations/transfer.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { kindNever, kindUnion } from "../types/domains/domains.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeRow } from "../types/rows/type-rows.js";
import type { Relocation } from "./relocate.js";
import type { SharedFields } from "./shared-fields.js";

// A type parameter can become a union, or coincide with another arm.
// With a shape the closed members are asked again.
export function test(fields: SharedFields, map: Relocation, row: Test, rows: mut<BodyRows>): Test {
    const types: borrow<Types> = fields.types;
    const shape = row.shape;
    if (shape !== null) {
        const fitting = fields.arms(rows.places.at(row.place).type, map.type(shape));
        return new Test(row.result, row.place, rows.pool.run(fitting), null, map.type(row.view));
    }

    const result = map.matches.lookup(row.result.position, 0);
    if (result === null) {
        throw new Error("Missing closed test");
    }
    const matched = new Id<TypeRow>(result);
    let arms = new IdList<TypeRow>();
    if (types.kind(matched).same(kindUnion)) {
        for (let i: uint32 = 0; i < types.alternativeCount(matched); i += 1) {
            arms.append(types.alternative(matched, i));
        }
    } else if (!types.kind(matched).same(kindNever)) {
        arms.append(matched);
    }
    return new Test(row.result, row.place, rows.pool.run(arms), null, map.type(row.view));
}

// When the source and projected arm have become the same storage, there is no payload step.
export function place(map: Relocation, fields: SharedFields, row: Place, rows: mut<BodyRows>): Place {
    const root = row.root;
    let parent = is<Id<Slot>>(root) ? rows.slots.at(root).type : null;
    let steps = new IdList<Step>();
    let changed = false;
    let storage = map.type(row.type);
    for (let i: uint32 = 0; i < row.steps.count; i += 1) {
        const id = rows.pool.at(row.steps, i);
        const step: Step = rows.steps.at(id);
        if (is<SharedStep>(step)) {
            const found = fields.step(step, parent, rows);
            steps.append(rows.steps.add(found));
            changed = true;
        } else if (
            is<ArmStep>(step) &&
            parent !== null &&
            (parent.same(step.type) || fields.types.kind(step.type).same(kindUnion))
        ) {
            // Part 4. A closed set of several alternatives is a view of
            // the containing union. No single payload has that type.
            if (i + 1 === row.steps.count) {
                storage = parent;
            }
            continue;
        } else {
            steps.append(id);
        }
        parent = stepType(step);
    }
    const path = !changed && steps.count() === row.steps.count ? row.steps : rows.pool.run(steps);
    return new Place(root, path, storage);
}

export function widen(map: Relocation, row: Widen, rows: mut<BodyRows>): Widen | Write {
    const from = map.type(row.from);
    const to = map.type(row.to);
    const value = map.taken(row.value);
    if (!from.same(to)) {
        return new Widen(row.result, from, to, value);
    }
    const target = rows.places.add(new Place(row.result, new Run<Step, BodyPool>(0, 0), to));
    return new Write(target, value, null);
}

// A type parameter can become the interface itself.
export function build(map: Relocation, row: InterfaceBuild, rows: mut<BodyRows>): InterfaceBuild | Write {
    const delivery = map.delivery(row.delivery);
    if (delivery !== null) {
        return new InterfaceBuild(row.result, delivery, row.value, row.access);
    }
    const type = rows.slots.at(row.result).type;
    return new Write(rows.places.add(new Place(row.result, new Run<Step, BodyPool>(0, 0), type)), row.value, null);
}
