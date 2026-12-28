import type { Reports } from "./reports.js";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import type { ProviderIssue } from "@program/targets/selection/cycles";
import { Providers } from "@program/targets/selection/providers";
import type { Selection } from "@program/targets/selection/selection";
import type { TypeId } from "@types/rows/type-rows";
import { BodyList } from "@program/rows/body-list";
import { written } from "@program/rows/order";
import type { BrokerPlan } from "@program/targets/selection/wait";

// Keep only the checked identities. The command retains its owned plan.
export class BrokerEntries implements ImplicitlyCopyable {
    readonly endpoint: TypeId;
    readonly handleType: TypeId;
    readonly readyWhile: InstanceId;
    readonly handle: InstanceId;
    readonly wake: InstanceId;
    readonly wait: InstanceId;
    readonly cancel: InstanceId;
    readonly shutdown: InstanceId;

    constructor(plan: BrokerPlan) {
        this.endpoint = plan.endpoint;
        this.handleType = plan.handleType;
        this.readyWhile = plan.readyWhile;
        this.handle = plan.handle;
        this.wake = plan.wake;
        this.wait = plan.wait;
        this.cancel = plan.cancel;
        this.shutdown = plan.shutdown;
    }
}

// The entry is ordinary code. Anchor the generated calls to its first
// reached operation. Only demand for that exact body activates them.
function brokerRequests(program: Program, broker: BrokerEntries, providers: mut<Providers>): void {
    const bodies = new BodyList(program);
    const number = bodies.instance(broker.readyWhile);
    const code = bodies.code(program, number);
    const order = written(code.body, code.body.root);
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        const id = order.at(i);
        if (!code.reached(id)) continue;
        providers.operation(number, id, broker.handle);
        providers.operation(number, id, broker.wake);
        providers.operation(number, id, broker.wait);
        providers.operation(number, id, broker.cancel);
        providers.operation(number, id, broker.shutdown);
        return;
    }
}

export function requests(program: Program, broker: BrokerEntries | null, reports: Reports | null): Providers {
    let providers = new Providers();
    if (broker !== null) brokerRequests(program, broker, providers);
    if (reports === null) return move(providers);
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        const role = program.external(id).rules.effects.runtime ?? "";
        if (role === "failure.host") providers.adapter(id, reports.factory);
    }
    return move(providers);
}

export function checkRequests(program: Program, selected: Selection, providers: Providers, reports: Reports | null): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const row = rowAt(selected.demand, i);
        const id = row.subject;
        if (row.reason !== "External" || !is<Id<ExternalKey>>(id)) continue;
        const external = program.external(id);
        const role = external.rules.effects.runtime ?? "";
        if (role === "failure.detail" && (reports === null || !external.signature.result.same(reports.detail))) {
            return new Refusal("CSHARP_LINK", "Missing matching failure detail plan.", siteOf(program, row.origin));
        }
        if (role !== "failure.host") continue;
        let request = providers.atAdapter(id);
        if (request === null) return new Refusal("CSHARP_LINK", "Missing installed provider for " + role, siteOf(program, row.origin));
        while (request !== null) {
            const use = selected.providers.get(request);
            if (use === null || use.adapter === null || !use.adapter.same(id)) {
                return new Refusal("CSHARP_LINK", "Incomplete provider selection for " + role, siteOf(program, row.origin));
            }
            request = providers.next(request);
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
        if (first === null) first = at;
        path.add(`${at.instance}/${at.source} at ${at.start} request ${use.request} for instance ${use.source.position}`);
    }
    return new Refusal("CSHARP_LINK", issue.reason + " " + path.join(" -> "), first);
}
