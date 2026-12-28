import { Id } from "@base/identity/id";
import { TextIndex } from "@base/text/text-index";
import type { Instance } from "@core/bodies/function";
import type { InstanceKey } from "@core/storage/key";
import { is, move, type borrow, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { structName } from "../layout/class.js";
import { RoutineNames } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { RoutineName } from "../tree/routine.js";
import { moduleName } from "./modules.js";
import type { Report } from "./report.js";
import { functionName, publicIdentifier, publicWord } from "./names.js";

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

export function routineNames(program: Program, selection: Selection, report: Report | null): RoutineNames {
    let seen = new TextIndex(0xffff_fff0);
    let repeated = new TextIndex(0xffff_fff0);
    let names = new RoutineNames(selection.bodies.instances);
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        const id = row.subject;
        if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) continue;
        const instance: borrow<Instance> = program.instance(id);
        const home = owner(program, instance, report);
        if (home === null) continue;
        const key = concat(home, concat("::", spelling(instance)));
        if (seen.lookup(key) !== null) repeated.intern(key);
        else seen.intern(key);
    }
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        const id = row.subject;
        if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) continue;
        const instance: borrow<Instance> = program.instance(id);
        const home = owner(program, instance, report);
        const worker = functionName(id);
        let name = worker;
        if (home !== null) {
            const word = spelling(instance);
            const key = concat(home, concat("::", word));
            // A value.clone() in a copy operation must still call Clone.
            name = word === "clone" || repeated.lookup(key) !== null
                ? concat("ts0_member_", concat(worker, concat("_", publicWord(word)))) : publicIdentifier(word);
        }
        names.add(id, new RoutineName(moduleName(instance.module), worker, home, name));
    }
    return move(names);
}

export function routinePath(item: RoutineName): string {
    return concat("crate::", concat(item.scope(), concat("::", item.name)));
}
