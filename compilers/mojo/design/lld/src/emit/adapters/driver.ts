import { design } from "../../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { Driver } from "@program/rows/driver";
import type { ExpressionId } from "../frame/expression.js";

export function applicationEntry(driver: Driver, main: InstanceId): InstanceId {
    design();
}

export function callerExecutor(required: boolean, caller: ExpressionId | null): ExpressionId | null {
    design();
}
