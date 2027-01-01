import { PairIndex } from "../../base/identity/pair-index.js";
import { Call, type Target } from "../../core/operations/call.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import type {
    ClosureId,
    ClosureKey,
    DeliveryId,
    DeliveryKey,
    ExternalId,
    ExternalKey,
    InstanceId,
    InstanceKey,
    ModuleConstantId,
} from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import {
    type owned,
    Error,
    type borrow,
    type ImplicitlyCopyable,
    is,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { ModuleId } from "../../source/project.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { DriverBodies } from "./driver.js";
import type { BodyList } from "./body-list.js";
import type { Entry, ExportedAlias } from "./boundary.js";
import type { Program } from "./program.js";

export type Subject =
    TypeId | InstanceId | ClosureId | ExternalId | DeliveryId | ModuleConstantId | ConstantId | Id<ExportedAlias>;

export class Source implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly position: uint32;

    constructor(origin: Origin, position: uint32) {
        this.origin = origin;
        this.position = position;
    }
}

export class UseSite implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly home: ModuleId;
    readonly source: Source | null;
    readonly body: uint32 | null;
    readonly operation: OperationId | null;

    constructor(
        origin: Origin,
        home: ModuleId,
        source: Source | null,
        body: uint32 | null,
        operation: OperationId | null,
    ) {
        this.origin = origin;
        this.home = home;
        this.source = source;
        this.body = body;
        this.operation = operation;
    }
}

export class Demand implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly reason: string;
    readonly origin: Origin;
    readonly home: ModuleId;
    readonly source: Source | null;
    readonly body: uint32 | null;
    readonly operation: OperationId | null;

    constructor(subject: Subject, reason: owned<string>, at: UseSite) {
        this.subject = subject;
        this.reason = reason;
        this.origin = at.origin;
        this.home = at.home;
        this.source = at.source;
        this.body = at.body;
        this.operation = at.operation;
    }
}

// The selected entries and their first-demand edges always belong to one program.
export class DemandGraph {
    readonly program: borrow<Program, program>;
    readonly entries: borrow<List<Entry>, entries>;
    readonly rows: borrow<List<Demand>, rows>;

    constructor(program: Program, entries: List<Entry>, rows: List<Demand>) {
        this.program = program;
        this.entries = entries;
        this.rows = rows;
    }
}

// Keep program identities. The constant pool can be much larger than the demanded part of it.
export class DemandIndex {
    private jobs: PairIndex;
    private retained: PairIndex;
    private code: Uint32Vector;
    private exposed: Uint32Vector;
    private providers: Uint32Vector;
    private constants: PairIndex;
    private deliveries: Uint32Vector;
    private releases: Uint32Vector;

    readonly driver: DriverBodies;

    constructor(graph: DemandGraph, bodies: BodyList, driver: DriverBodies, retained: List<UseSite>) {
        const program: borrow<Program> = graph.program;
        const entries: borrow<List<Entry>> = graph.entries;
        const demand: borrow<List<Demand>> = graph.rows;
        this.driver = driver;
        this.jobs = new PairIndex();
        this.retained = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
            const site = rowAt(retained, i);
            const body = site.body;
            const operation = site.operation;
            if (body === null || operation === null) {
                throw new Error("Missing retained task call");
            }
            this.retained.insert(body, operation.position, 0);
        }
        this.code = zeros(bodies.count);
        this.exposed = zeros(bodies.instances);
        this.providers = zeros(program.externals());
        this.constants = new PairIndex();
        this.deliveries = zeros(program.deliveries());
        this.releases = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            this.exposed.replace(rowAt(entries, i).instance.position, 1);
        }
        for (let i: uint32 = 0; i < rowCount(demand); i += 1) {
            const row = rowAt(demand, i);
            const id = row.subject;
            if (is<Id<InstanceKey>>(id) && row.reason === "Code") {
                this.code.replace(bodies.instance(id), i + 1);
            } else if (is<Id<ClosureKey>>(id) && row.reason === "Code") {
                this.code.replace(bodies.closure(id), i + 1);
            } else if (is<Id<ExternalKey>>(id) && row.reason === "External") {
                this.providers.replace(id.position, 1);
            } else if (is<Id<Constant>>(id)) {
                const next = this.constants.count();
                this.constants.insert(id.position, 0, next);
            } else if (is<Id<DeliveryKey>>(id)) {
                if (row.reason === "Owned") {
                    this.deliveries.replace(id.position, 2);
                } else if (this.deliveries.at(id.position) === 0) {
                    this.deliveries.replace(id.position, 1);
                }
            } else if (is<Id<TypeRow>>(id) && row.reason === "End") {
                this.releases.replace(id.position, 1);
            }
        }
    }

    // A pending task from this call needs an owner until awaited, transferred or closed.
    retainsTask(body: uint32, operation: OperationId): boolean {
        return this.retained.lookup(body, operation.position) !== null;
    }

    choose(this: mut<DemandIndex>, body: uint32, operation: OperationId, target: InstanceId): void {
        this.jobs.insert(body, operation.position, target.position);
    }

    job(body: uint32, operation: OperationId): InstanceId | null {
        const choice = this.jobs.lookup(body, operation.position);
        return choice === null ? null : new Id<InstanceKey>(choice);
    }

    target(body: uint32, operation: OperationId, call: Call): Target {
        // Bounded jobs have an entry on the worker. The submitting operation stays external.
        return is<Id<InstanceKey>>(call.target) ? (this.job(body, operation) ?? call.target) : call.target;
    }

    call(body: uint32, operation: OperationId, row: Call): Call {
        return new Call(row.result, this.target(body, operation, row), row.inputs);
    }

    // First Code demand for a body. Its requester precedes it in discovery order.
    cause(number: uint32): uint32 | null {
        const row = this.code.at(number);
        return row === 0 ? null : row - 1;
    }

    body(number: uint32): boolean {
        return this.code.at(number) !== 0;
    }
    entry(id: InstanceId): boolean {
        return this.exposed.at(id.position) !== 0;
    }
    external(id: ExternalId): boolean {
        return this.providers.at(id.position) !== 0;
    }
    constantCount(): uint32 {
        return this.constants.count();
    }
    constantAt(position: uint32): ConstantId {
        return new Id<Constant>(this.constants.leftAt(position));
    }
    constantPosition(id: ConstantId): uint32 {
        const position = this.constants.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing constant demand");
        }
        return position;
    }
    constant(id: ConstantId): boolean {
        return this.constants.lookup(id.position, 0) !== null;
    }
    delivery(id: DeliveryId): boolean {
        return this.deliveries.at(id.position) !== 0;
    }
    ownsDelivery(id: DeliveryId): boolean {
        return this.deliveries.at(id.position) === 2;
    }
    release(type: TypeId): boolean {
        return this.releases.at(type.position) !== 0;
    }
}
