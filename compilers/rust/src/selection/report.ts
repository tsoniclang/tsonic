import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { type borrow, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { failurePlan, type FailurePlan } from "@program/targets/selection/failure";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import { Providers } from "@program/targets/selection/providers";
import type { Selection } from "@program/targets/selection/selection";
import { optionalPayload } from "@program/types/type-contents";
import type { Links } from "./links.js";
import { ErrorAction, MachineTarget, NativeError } from "@core/operations/machine";
import type { TypeId } from "@types/rows/type-rows";

export class ReportSource implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;
    readonly exported: string;

    constructor(instance: string, module: string, exported: string) {
        this.instance = instance;
        this.module = module;
        this.exported = exported;
    }
}

export class Report implements ImplicitlyCopyable {
    readonly factory: InstanceId;
    readonly type: TypeId;
    readonly detail: TypeId;

    constructor(factory: InstanceId, type: TypeId, detail: TypeId) {
        this.factory = factory;
        this.type = type;
        this.detail = detail;
    }

    // These classes are defined in the selected runtime's fault module.
    supplies(program: Program, type: TypeId): boolean {
        if (this.type.position === type.position || this.detail.position === type.position) {
            return true;
        }
        const fields = program.fieldsOf(this.detail);
        if (fields === null || fields.count !== 2) {
            return false;
        }
        const kinds = program.field(program.at(fields, 0)).type;
        for (let i: uint32 = 0; i < program.types.alternativeCount(kinds); i += 1) {
            if (program.types.alternative(kinds, i).position === type.position) {
                return true;
            }
        }
        return false;
    }
}

export function reportOf(program: Program, plan: FailurePlan): Report | null {
    const payload = optionalPayload(program, plan.detail);
    if (payload === null) {
        return null;
    }
    return new Report(plan.factory, plan.report, payload);
}

function resolve(program: Program, source: ReportSource): Report | null {
    const plan = failurePlan(program, source.instance, source.module, source.exported);
    return plan === null ? null : reportOf(program, plan);
}

function invalid(): Refusal {
    return new Refusal("RUST_LINK", "Expected the checked common failure factory and its record layout", null);
}

export class Reports {
    private counters: List<uint32>;
    private sites: List<uint32>;
    private report: Report | null;

    constructor() {
        this.counters = createList<uint32>();
        this.sites = createList<uint32>();
        this.report = null;
    }

    request(
        this: mut<Reports>,
        program: Program,
        source: ReportSource | Report | null,
        executor: ExecutorPlan | null,
        idle: InstanceId | null,
        links: Links,
    ): Providers | Refusal {
        let requests = new Providers();
        if (executor !== null) {
            requests.executor(executor);
        }
        if (source === null && idle === null) {
            return move(requests);
        }
        if (source !== null) {
            const resolved = is<Report>(source) ? source : resolve(program, source);
            if (resolved === null) {
                return invalid();
            }
            this.report = resolved;
        }
        const report = this.report;
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            const effects = program.external(id).rules.effects;
            if (idle !== null && (effects.runtime ?? "") === "loop.idle") {
                appendRow(this.counters, requests.adapter(id, idle));
            }
            if (report !== null && links.ioError(program.external(id).rules.id)) {
                appendRow(this.sites, requests.adapter(id, report.factory));
            }
        }
        if (report === null) {
            return move(requests);
        }
        const factory = report.factory;
        const bodies = new BodyList(program);
        for (let b: uint32 = 0; b < bodies.count; b += 1) {
            const code: borrow<Verified> = bodies.code(program, b);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const row = code.body.row(id).operation;
                if (!is<Call>(row)) {
                    continue;
                }
                const target = row.target;
                if (!is<MachineTarget>(target)) {
                    continue;
                }
                const op = target.operation;
                if (is<ErrorAction>(op) && is<NativeError>(op.action)) {
                    appendRow(this.sites, requests.operation(b, id, factory));
                }
            }
        }
        return move(requests);
    }

    idle(selection: Selection): InstanceId | null {
        for (let i: uint32 = 0; i < rowCount(this.counters); i += 1) {
            const use = selection.providers.get(rowAt(this.counters, i));
            if (use !== null) {
                return use.source;
            }
        }
        return null;
    }

    selected(selection: Selection): Report | Refusal | null {
        let reached = false;
        const report = this.report;
        for (let i: uint32 = 0; i < rowCount(this.sites); i += 1) {
            const use = selection.providers.get(rowAt(this.sites, i));
            if (use === null) {
                continue;
            }
            if (report === null || !report.factory.same(use.source)) {
                return invalid();
            }
            reached = true;
        }
        return reached ? report : null;
    }
}
