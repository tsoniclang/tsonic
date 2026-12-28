import type { Reports } from "./reports.js";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import type { ProviderIssue } from "@program/targets/selection/cycles";
import { Providers } from "@program/targets/selection/providers";
import type { Selection } from "@program/targets/selection/selection";
import type { WaitPlan } from "@program/targets/selection/wait";

// Keep only the checked identities. The command retains its owned plan.
export class WaitEntries implements ImplicitlyCopyable {
    readonly open: InstanceId;
    readonly change: InstanceId;
    readonly sleep: InstanceId;
    readonly wake: InstanceId;
    readonly close: InstanceId;

    constructor(plan: WaitPlan) {
        this.open = plan.open;
        this.change = plan.change;
        this.sleep = plan.sleep;
        this.wake = plan.wake;
        this.close = plan.close;
    }
}

export function requests(program: Program, wait: WaitEntries | null, reports: Reports | null): Providers {
    let providers = new Providers();
    if (wait === null && reports === null) return move(providers);
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        const role = program.external(id).rules.effects.runtime ?? "";
        if (role === "failure.host" && reports !== null) providers.adapter(id, reports.factory);
        if (role !== "io.ready" || wait === null) continue;
        providers.adapter(id, wait.open);
        providers.adapter(id, wait.change);
        providers.adapter(id, wait.sleep);
        providers.adapter(id, wait.wake);
        providers.adapter(id, wait.close);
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
        if (role !== "io.ready" && role !== "failure.host") continue;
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
