import { Id } from "@base/identity/id";
import type { CallableConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import { is } from "@platform/core";
import type { Program } from "@program/rows/program";
import { concat } from "../../platform/format.js";
import { moduleName } from "../../selection/modules.js";
import { arrowPath, externalName, functionName } from "../../selection/names.js";
import { FunctionValue } from "../../tree/expression.js";

export function plain(program: Program, row: CallableConstant): FunctionValue {
    const target = row.target;
    const count = program.types.parameterCount(row.type);
    if (is<Id<InstanceKey>>(target)) {
        const instance = program.rows.instances.at(target);
        const home = concat("crate::", concat(moduleName(instance.module), "::"));
        return new FunctionValue(arrowPath(row.type), concat(home, functionName(target)), count, instance.code.facts.fails);
    }
    const external = program.rows.externals.at(target);
    return new FunctionValue(arrowPath(row.type), concat("crate::", externalName(target)), count, external.rules.effects.mayFail);
}
