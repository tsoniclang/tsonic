import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { structName } from "../layout/class.js";
import { RoutineNames } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { RoutineName } from "../tree/routine.js";
import { moduleName } from "./modules.js";
import type { Report } from "./report.js";
import { closureName, functionName, RustNames } from "./names.js";

function owner(program: Program, instance: Instance, report: Report | null): string | null {
    const type = instance.application.owner;
    if (type === null) return null;
    if (report !== null && report.supplies(program, type)) return null;
    const layout = program.classLayout(type);
    if (layout === null || layout.form.external !== null) return null;
    return concat("tsonic_types::", structName(type));
}

function spelling(instance: Instance): string {
    return instance.form.receiver !== null ? "new" : instance.name;
}

function reserve(words: mut<RustNames>, instance: Instance, home: string | null, worker: string): void {
    const module = moduleName(instance.module);
    const name = spelling(instance);
    if (instance.form.yields) {
        words.occupy(module, concat("produce_", worker));
        words.occupy(module, concat("Walk_", worker));
    }
    if (home !== null) {
        // A value.clone() in a copy operation must still call Clone.
        if (name === "clone") words.occupy(home, name);
        words.reserve(home, name);
        return;
    }
    if (name === "Some" || name === "None" || name === "Ok" || name === "Err" || name === "drop") words.occupy(module, name);
    words.reserve(module, name);
}

export function routineNames(program: Program, selection: Selection, report: Report | null): RoutineNames {
    let words = new RustNames();
    let names = new RoutineNames(selection.bodies.instances);
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        const id = row.subject;
        if (row.reason !== "Code") continue;
        if (is<Id<ClosureKey>>(id)) words.occupy(moduleName(row.home), closureName(id));
        if (!is<Id<InstanceKey>>(id)) continue;
        const instance: borrow<Instance> = program.instance(id);
        reserve(words, instance, owner(program, instance, report), functionName(id));
    }
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        const id = row.subject;
        if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) continue;
        const instance: borrow<Instance> = program.instance(id);
        const home = owner(program, instance, report);
        const module = moduleName(instance.module);
        const name = words.claim(home === null ? module : home, spelling(instance));
        names.add(id, new RoutineName(module, functionName(id), home, name));
    }
    return move(names);
}

export function routinePath(item: RoutineName): string {
    return concat("crate::", concat(item.scope(), concat("::", item.name)));
}
