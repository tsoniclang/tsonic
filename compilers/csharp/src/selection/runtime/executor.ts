import type { ImplicitlyCopyable } from "@platform/core";
import type { Reports } from "./reports.js";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import type { ProviderIssue } from "@program/targets/selection/cycles";
import { Providers } from "@program/targets/selection/providers";
import type { Selection } from "@program/targets/selection/selection";
import { BrokerCalls } from "../../tree/binding.js";
import { BodyList } from "@program/rows/body-list";
import { written } from "@program/rows/order";
import type { OperationId } from "@core/operations/operation";
import type { BrokerPlan, EventPlan } from "@program/targets/selection/wait";

// Keep only the checked identities. The command retains its owned plan.
export class BrokerEntries implements ImplicitlyCopyable {
    readonly readyWhile: InstanceId;
    readonly handle: InstanceId;
    readonly wake: InstanceId;
    readonly wait: InstanceId;
    readonly cancel: InstanceId;
    readonly shutdown: InstanceId;

    constructor(plan: BrokerPlan) {
        this.readyWhile = plan.readyWhile;
        this.handle = plan.handle;
        this.wake = plan.wake;
        this.wait = plan.wait;
        this.cancel = plan.cancel;
        this.shutdown = plan.shutdown;
    }

    calls(): BrokerCalls {
        return new BrokerCalls(
            this.handle.position,
            this.wake.position,
            this.wait.position,
            this.cancel.position,
            this.shutdown.position,
        );
    }
}

// Only demand for the exact entry activates its provider calls.
function first(program: Program, bodies: BodyList, number: uint32): OperationId | null {
    const code = bodies.code(program, number);
    const order = written(code.body, code.body.root);
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        const id = order.at(i);
        if (code.reached(id)) {
            return id;
        }
    }
    return null;
}

export function requests(
    program: Program,
    broker: BrokerEntries | null,
    reports: Reports | null,
    adapters: mut<Map<uint32, uint32>>,
    events: EventPlan | null,
): Providers {
    let providers = new Providers();
    const bodies = new BodyList(program);
    if (events !== null) {
        const number = bodies.instance(events.eventOwner);
        const id = first(program, bodies, number);
        if (id !== null) {
            providers.operation(number, id, events.offer);
        }
    }
    if (broker !== null) {
        const number = bodies.instance(broker.readyWhile);
        const id = first(program, bodies, number);
        if (id !== null) {
            providers.operation(number, id, broker.handle);
            providers.operation(number, id, broker.wake);
            providers.operation(number, id, broker.wait);
            providers.operation(number, id, broker.cancel);
            providers.operation(number, id, broker.shutdown);
        }
    }
    if (reports === null) {
        return move(providers);
    }
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        const role = program.external(id).rules.effects.runtime ?? "";
        if (role === "failure.host") {
            adapters.set(i, providers.adapter(id, reports.factory));
        }
    }
    return move(providers);
}

export function checkRequests(
    program: Program,
    selected: Selection,
    adapters: Map<uint32, uint32>,
    reports: Reports | null,
): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const row = rowAt(selected.demand, i);
        const id = row.subject;
        if (row.reason !== "External" || !is<Id<ExternalKey>>(id)) {
            continue;
        }
        const external = program.external(id);
        const role = external.rules.effects.runtime ?? "";
        if (role === "failure.detail" && (reports === null || !external.signature.result.same(reports.detail))) {
            return new Refusal("CSHARP_LINK", "Missing matching failure detail plan.", siteOf(program, row.origin));
        }
        if (role !== "failure.host") {
            continue;
        }
        if (reports === null || !adapters.has(id.position)) {
            return new Refusal("CSHARP_LINK", "Missing installed provider for " + role, siteOf(program, row.origin));
        }
        const use = selected.providers.get(adapters[id.position]);
        if (use === null || use.adapter === null || !use.adapter.same(id) || !use.source.same(reports.factory)) {
            return new Refusal("CSHARP_LINK", "Incomplete provider selection for " + role, siteOf(program, row.origin));
        }
    }
    return null;
}

export function providerProblem(program: Program, issue: ProviderIssue): Refusal {
    let first: SourceSite | null = null;
    let path: string[] = [];
    for (let i: uint32 = 0; i < rowCount(issue.uses); i += 1) {
        const use = rowAt(issue.uses, i);
        const at = siteOf(program, use.site.origin);
        if (first === null) {
            first = at;
        }
        path.add(
            `${at.instance}/${at.source} at ${at.start} request ${use.request} for instance ${use.source.position}`,
        );
    }
    return new Refusal("CSHARP_LINK", issue.reason + " " + path.join(" -> "), first);
}
