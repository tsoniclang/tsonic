import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { moduleName } from "../selection/modules.js";
import { functionName } from "../selection/names.js";
import { Start } from "../tree/item.js";

export function startModule(program: Program, main: InstanceId, tasks: boolean): Start {
    return new Start(moduleName(program.rows.instances.at(main).module), functionName(main), program.rows.instances.at(main).code.facts.fails, program.rows.instances.at(main).form.waits, tasks);
}
