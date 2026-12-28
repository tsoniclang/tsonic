import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { ordinaryForm } from "../../../core/bodies/function.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { ExternalId, InstanceId, InstanceKey } from "../../../core/storage/key.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { UseSite } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";
import type { ExecutorPlan } from "./executor.js";

// LLD 24 §2. A source instance carries its checked signature and effects.
// Distinct paths to the same checked export denote one function.
export function runtimeFunction(program: Program, instance: string, module: string, exported: string): InstanceId | null {
    let found: InstanceId | null = null;
    for (let i: uint32 = 0; i < program.runtimeFunctions(); i += 1) {
        const entry = program.runtimeFunction(i);
        const owner = program.module(entry.root);
        if (owner.packageInstance !== instance || owner.name !== module || entry.name !== exported) continue;
        if (found !== null && !found.same(entry.instance)) return null;
        found = entry.instance;
    }
    return found;
}

class Request {
    readonly source: InstanceId;
    next: uint32 | null;
    last: uint32;

    constructor(source: InstanceId, position: uint32) {
        this.source = source;
        this.next = null;
        this.last = position;
    }
}

export class ProviderUse implements ImplicitlyCopyable {
    readonly request: uint32;
    readonly source: InstanceId;
    readonly site: UseSite;
    // Null for a request at site.operation.
    readonly adapter: ExternalId | null;

    constructor(request: uint32, source: InstanceId, site: UseSite, adapter: ExternalId | null) {
        this.request = request;
        this.source = source;
        this.site = site;
        this.adapter = adapter;
    }

    problem(program: Program): string | null {
        const id = this.source;
        if (!program.runtimeSource(id)) return "Missing";
        if (id.position >= program.instances() || program.kernels.deviceOnly(id.position)
            || !program.instance(id).form.same(ordinaryForm)) return "Incompatible";
        return null;
    }
}

export class Providers {
    driver: IdList<InstanceKey>;
    private requests: List<Request>;
    private byOperation: PairIndex;
    private byAdapter: PairIndex;

    constructor() {
        this.driver = new IdList<InstanceKey>();
        this.requests = createList<Request>();
        this.byOperation = new PairIndex();
        this.byAdapter = new PairIndex();
    }

    // Reserve one driver. Discovery makes it a caller only for selected executor work.
    executor(this: mut<Providers>, plan: ExecutorPlan): void {
        this.driver.clear();
        this.driver.append(plan.enter);
        this.driver.append(plan.stop);
        this.driver.append(plan.port);
        this.driver.append(plan.post);
        this.driver.append(plan.run);
    }

    operation(this: mut<Providers>, body: uint32, id: OperationId, source: InstanceId): uint32 {
        const first = this.byOperation.insert(body, id.position, rowCount(this.requests));
        return this.require(first, source);
    }

    adapter(this: mut<Providers>, external: ExternalId, source: InstanceId): uint32 {
        const first = this.byAdapter.insert(external.position, 0, rowCount(this.requests));
        return this.require(first, source);
    }

    // Preserve registration order within a site even when sites alternate.
    private require(this: mut<Providers>, first: uint32 | null, source: InstanceId): uint32 {
        const index = rowCount(this.requests);
        if (first !== null) {
            const last = rowAt(this.requests, first).last;
            let tail = editRow(this.requests, last);
            tail.next = index;
            let head = editRow(this.requests, first);
            head.last = index;
        }
        appendRow(this.requests, new Request(source, index));
        return index;
    }

    atOperation(body: uint32, id: OperationId): uint32 | null { return this.byOperation.lookup(body, id.position); }
    atAdapter(external: ExternalId): uint32 | null { return this.byAdapter.lookup(external.position, 0); }
    next(index: uint32): uint32 | null { return rowAt(this.requests, index).next; }

    use(index: uint32, site: UseSite, adapter: ExternalId | null): ProviderUse {
        return new ProviderUse(index, rowAt(this.requests, index).source, site, adapter);
    }
}

export class ProviderPlan {
    private positions: PairIndex;
    private uses: List<ProviderUse>;

    constructor() {
        this.positions = new PairIndex();
        this.uses = createList<ProviderUse>();
    }

    record(this: mut<ProviderPlan>, use: ProviderUse): uint32 {
        const position = rowCount(this.uses);
        this.positions.insert(use.request, 0, position);
        appendRow(this.uses, use);
        return position;
    }

    count(): uint32 { return rowCount(this.uses); }
    at(index: uint32): ProviderUse { return rowAt(this.uses, index); }

    get(request: uint32): ProviderUse | null {
        const position = this.positions.lookup(request, 0);
        return position === null ? null : this.at(position);
    }
}
