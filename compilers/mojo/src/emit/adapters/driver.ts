// LLD 10. The selected driver is already restricted to the reached facilities.
// Body indices and external indices belong to different tables.
import type { InstanceId } from "@core/storage/key";
import { Error } from "@platform/core";
import type { Driver } from "@program/rows/driver";
import type { ExpressionId } from "../frame/expression.js";

export function applicationEntry(driver: Driver, main: InstanceId): InstanceId {
    const start = driver.start;
    return start === null ? main : start;
}

export function callerExecutor(required: boolean, caller: ExpressionId | null): ExpressionId | null {
    if (!required) {
        return null;
    }
    if (caller === null) {
        throw new Error("The selected call needs the current executor");
    }
    return caller;
}
