// LLD 10. The selected driver is already restricted to the reached facilities.
// Body indices and external indices belong to different tables.
import type { ExternalId, InstanceId } from "@core/storage/key";
import { Error } from "@platform/core";
import type { Driver } from "@program/rows/driver";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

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

// Uncaught also handles an escaping failure without an ordinary caller.
export function externalExecutor(link: Link, id: ExternalId): boolean {
    const uncaught = link.layout.selected.driver.uncaught;
    return (uncaught !== null && uncaught.same(id)) || link.program.external(id).rules.effects.needsExecutor;
}
