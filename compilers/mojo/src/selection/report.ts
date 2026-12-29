// Lowering §24.1. Select a private implementation through shared requests.
import { Id } from "@base/identity/id";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { Body } from "@core/bodies/body";
import { ErrorAction, MachineTarget, NativeError } from "@core/operations/machine";
import { Call } from "@core/operations/call";
import type { OperationRow } from "@core/operations/operation";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { type borrow, is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { ProviderIssue } from "@program/targets/selection/cycles";
import { Providers, type ProviderPlan } from "@program/targets/selection/providers";
import { produces } from "@types/domains/domains";
import { concat, decimal } from "../platform/format.js";

export class ReportRequests {
    readonly providers: Providers;
    private readonly factory: InstanceId;
    private readonly requests: List<uint32>;

    constructor(program: Program, factory: InstanceId, executor: ExecutorPlan | null, idle: InstanceId | null) {
        let providers = new Providers();
        let requests = createList<uint32>();
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            const row = program.external(id);
            const effects = row.rules.effects;
            const delayed = produces(program.types.kind(row.signature.result));
            const role = effects.runtime ?? "";
            if (
                role !== "failure.detail" &&
                role !== "failure.claim" &&
                !effects.mayFail &&
                !(delayed && (effects.executionMayFail || effects.closeMayFail))
            ) {
                continue;
            }
            const request = providers.adapter(id, factory);
            appendRow(requests, request);
        }
        const bodies = new BodyList(program);
        for (let index: uint32 = 0; index < bodies.count; index += 1) {
            const body: borrow<Body> = bodies.code(program, index).body;
            for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
                const id = new Id<OperationRow>(i);
                const operation = body.row(id).operation;
                if (!is<Call>(operation)) {
                    continue;
                }
                const target = operation.target;
                if (!is<MachineTarget>(target)) {
                    continue;
                }
                const row = target.operation;
                if (!is<ErrorAction>(row) || is<NativeError>(row.action)) {
                    continue;
                }
                const request = providers.operation(index, id, factory);
                appendRow(requests, request);
            }
        }
        if (executor !== null) {
            providers.executor(executor);
        }
        if (idle !== null) {
            for (let i: uint32 = 0; i < program.externals(); i += 1) {
                const id = new Id<ExternalKey>(i);
                const role = program.external(id).rules.effects.runtime;
                if (role !== null && role === "loop.idle") {
                    providers.adapter(id, idle);
                }
            }
        }
        this.factory = factory;
        this.requests = move(requests);
        this.providers = move(providers);
    }

    check(program: Program, plan: ProviderPlan): Refusal | null {
        for (let i: uint32 = 0; i < rowCount(this.requests); i += 1) {
            const use = plan.get(rowAt(this.requests, i));
            if (use === null) {
                continue;
            }
            if (!use.source.same(this.factory)) {
                return new Refusal(
                    "MOJO_LINK",
                    "Incompatible failure report factory",
                    siteOf(program, use.site.origin),
                );
            }
        }
        return null;
    }
}

export function providerProblem(program: Program, problem: ProviderIssue): Refusal {
    let message = concat("Failure provider: ", problem.reason);
    for (let i: uint32 = 0; i < rowCount(problem.uses); i += 1) {
        const site = siteOf(program, rowAt(problem.uses, i).site.origin);
        message = concat(concat(message, " -> "), concat(concat(site.source, "@"), decimal(site.start)));
    }
    const first = rowCount(problem.uses) === 0 ? null : siteOf(program, rowAt(problem.uses, 0).site.origin);
    return new Refusal("MOJO_LINK", message, first);
}
