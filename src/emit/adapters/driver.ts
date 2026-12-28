// LLD 10. The selected driver is already restricted to the reached facilities.
// Body indices and external indices belong to different tables.
import { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId } from "@core/storage/key";
import { Error, type mut } from "@platform/core";
import { type Driver, validDriverIds } from "@program/rows/driver";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId, invoke, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { selectedExternal } from "./foreign.js";

export function applicationEntry(driver: Driver, main: InstanceId, library: boolean): InstanceId {
    const start = driver.start;
    return library || start === null ? main : start;
}

export function callerExecutor(required: boolean, caller: ExpressionId | null): ExpressionId | null {
    if (!required) return null;
    if (caller === null) throw new Error("The selected call needs the current executor");
    return caller;
}

// The entry is the application main or its zero-source-argument wrapper.
// Exported functions keep their ordinary parameter list and caller executor.
export function startApplication(link: mut<Link>, driver: Driver, main: InstanceId,
    needsExecutor: boolean, caller: ExpressionId | null): ExpressionId {
    if (!validDriverIds(driver, link.program.instances(), link.program.externals())) throw new Error("Invalid Mojo driver ids");
    const entry = applicationEntry(driver, main, false);
    const binding = link.instance(entry);
    const callee = reference(link.tree, binding);
    let inputs = new IdList<Expression>();
    const executor = callerExecutor(needsExecutor, caller);
    if (executor !== null) inputs.append(executor);
    return invoke(link.tree, callee, inputs);
}

// For each reached facility the caller supplies the matching closed
// external effect. Never recover a role by matching a package or a name.
export function driverCall(link: mut<Link>, driver: Driver, selected: ExternalId | null, needsExecutor: boolean,
    caller: ExpressionId | null, given: IdList<Expression>, place: ExpressionId): ExpressionId {
    if (selected === null) throw new Error("Missing selected driver external");
    if (!validDriverIds(driver, link.program.instances(), link.program.externals())) throw new Error("Invalid Mojo driver ids");
    const suspend = driver.suspend;
    const uncaught = driver.uncaught;
    const host = driver.host;
    const claim = driver.claim;
    if (!(suspend !== null && suspend.same(selected)) && !(uncaught !== null && uncaught.same(selected))
        && !(host !== null && host.same(selected)) && !(claim !== null && claim.same(selected))) {
        throw new Error("External does not belong to this driver");
    }
    const loop = callerExecutor(needsExecutor, caller);
    return selectedExternal(link, loop, selected, given, place, needsExecutor);
}
