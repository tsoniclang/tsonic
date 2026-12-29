import type { Selection } from "@program/targets/selection/selection";
import { neverFails } from "@core/bodies/verified";
import type { borrow } from "@platform/core";
import type { Instance } from "@core/bodies/function";
import { kindTask } from "@types/domains/domains";
import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Start } from "../tree/item.js";

export function startModule(program: Program, main: InstanceId, layout: Layout): Start {
    const selected: borrow<Selection> = layout.selection;
    const wrapper = selected.driver.start;
    if (wrapper !== null) {
        const item = layout.routines.at(wrapper);
        const body = selected.bodies.instance(wrapper);
        return new Start(item.scope(), item.name, selected.failures.body(body), "plain");
    }
    const instance: borrow<Instance> = program.instance(main);
    const item = layout.routines.at(main);
    const tasks = layout.needsLoop(main.position);
    const task = program.types.kind(instance.signature.result).same(kindTask);
    const mode = instance.form.waits ? "future" : task ? "task" : tasks ? "loop" : "plain";
    const fails = instance.form.waits
        ? !instance.code.effect().same(neverFails)
        : layout.selection.failures.body(main.position);
    return new Start(item.scope(), item.name, fails, mode);
}
