import type { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { is } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { ModuleId } from "@source/project";

export function homeOf(program: Program, body: SelectedBody): ModuleId {
    const key = body.id;
    const id = is<Id<InstanceKey>>(key) ? key : program.closure(key).owner;
    return program.instance(id).module;
}
