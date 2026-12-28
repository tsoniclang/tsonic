// LLD 10. The selected driver is already restricted to the reached facilities.
// Body indices and external indices belong to different tables.
import type { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId } from "@core/storage/key";
import { Error, type mut } from "@platform/core";
import type { Driver } from "@program/rows/driver";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { foreignCall, selectedExternal } from "./foreign.js";

export function applicationEntry(driver: Driver, main: InstanceId): InstanceId {
    const start = driver.start;
    return start === null ? main : start;
}

export function callerExecutor(required: boolean, caller: ExpressionId | null): ExpressionId | null {
    if (!required) return null;
    if (caller === null) throw new Error("The selected call needs the current executor");
    return caller;
}

// Driver entries are external ids, including the two executor seeds. Only
// the old provider path still carries implementation-specific loop state.
export function driverCall(link: mut<Link>, caller: ExpressionId | null, id: ExternalId,
    given: IdList<Expression>, place: ExpressionId): ExpressionId {
    const driver = link.layout.selected.driver;
    const suspend = driver.suspend;
    const uncaught = driver.uncaught;
    const host = driver.host;
    const claim = driver.claim;
    const seed = (suspend !== null && suspend.same(id)) || (uncaught !== null && uncaught.same(id));
    const report = (host !== null && host.same(id)) || (claim !== null && claim.same(id));
    const required = seed || link.program.external(id).rules.effects.needsExecutor;
    if (!report && !required) return foreignCall(link, caller, id, given, place);
    const loop = callerExecutor(required, caller);
    return selectedExternal(link, loop, id, given, place, required);
}
