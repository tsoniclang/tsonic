import type { borrow } from "@platform/core";
import type { Instance } from "@core/bodies/function";
import { kindTask } from "@types/domains/domains";
import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { moduleName } from "../selection/modules.js";
import { functionName } from "../selection/names.js";
import { Start } from "../tree/item.js";

export function startModule(program: Program, main: InstanceId, tasks: boolean): Start {
    const instance: borrow<Instance> = program.rows.instances.at(main);
    const task = program.types.kind(instance.signature.result).same(kindTask);
    const mode = instance.form.waits ? "future" : task ? "task" : tasks ? "loop" : "plain";
    return new Start(moduleName(instance.module), functionName(main), instance.code.facts.fails, mode);
}
