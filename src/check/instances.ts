import { Interfaces } from "./interfaces.js";
import { type DeclarationId, type EntryId, type NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { nextMergeWidth, OrderedPositions } from "../model/order.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Partition, TypeList, Types } from "../types/formation.js";
import type { Environment, Substitutions } from "../types/substitution.js";
import type { ReleaseSlot } from "./release.js";

export class Instance {
    readonly ordinal: uint32;
    readonly caller: uint32;
    readonly declaration: DeclarationId;
    readonly receiver: TypeId | null;
    readonly signature: TypeId;
    readonly bodyResult: TypeId;
    readonly enclosing: Environment | null;
    readonly environment: Environment;
    readonly site: Span;
    private images: PairIndex;
    private tests: PairIndex;
    private partitions: List<Partition>;
    private releases: List<ReleaseSlot | null> | null;
    private orders: List<List<ReleaseSlot> | null> | null;
    private trivial: uint32;
    private published: EntryId | null;
    private progress: "Cold" | "Checking" | "Ready" | "Failed";

    constructor(ordinal: uint32, declaration: DeclarationId, receiver: TypeId | null, signature: TypeId, bodyResult: TypeId,
        enclosing: Environment | null, environment: Environment, site: Span, caller: uint32) {
        this.images = new PairIndex();
        this.tests = new PairIndex();
        this.partitions = createList<Partition>();
        this.releases = null;
        this.orders = null;
        this.trivial = 0;
        this.published = null;
        this.progress = "Cold";
        this.caller = caller;
        this.ordinal = ordinal;
        this.declaration = declaration;
        this.receiver = receiver;
        this.signature = signature;
        this.bodyResult = bodyResult;
        this.enclosing = enclosing;
        this.environment = environment;
        this.site = site;
    }

    argumentsList(): TypeList | null {
        return this.environment.owner.index() === this.declaration.index() ? this.environment.argumentsList : null;
    }

    prepare(this: mut<Instance>, types: mut<Types>, substitutions: mut<Substitutions>, type: TypeId,
        reports: mut<Reports>, site: Span): boolean {
        if (!types.open(type) || this.images.lookup(type.index(), 0) !== null) return true;
        const outer = this.enclosing === null ? type : substitutions.project(types, this.enclosing, type, reports, site);
        if (outer === null) return false;
        const actual = substitutions.project(types, this.environment, outer, reports, site);
        if (actual === null) return false;
        if (types.open(actual)) throw new Error("Unclosed body type");
        this.images.insert(type.index(), 0, actual.index());
        return true;
    }

    type(types: Types, template: TypeId): TypeId {
        if (!types.open(template)) return template;
        const resolved = this.images.lookup(template.index(), 0);
        if (resolved === null) throw new Error("Unprepared occurrence type");
        return new TypeId(resolved);
    }

    recordIndex(this: mut<Instance>, node: NodeId, value: uint32): void {
        if (this.images.insert(node.index(), 1, value) !== null) throw new Error("Repeated fixed index");
    }

    constantIndex(node: NodeId): uint32 | null { return this.images.lookup(node.index(), 1); }

    recordRelease(this: mut<Instance>, source: NodeId, slot: ReleaseSlot | null): void {
        if (this.releases === null) this.releases = createList<ReleaseSlot | null>();
        if (this.images.insert(source.index(), 2, rowCount(this.releases)) !== null) throw new Error("Repeated release image");
        if (slot === null) this.trivial += 1;
        appendRow(this.releases, slot);
    }

    release(slot: ReleaseSlot): ReleaseSlot | null {
        if (this.releases === null) return slot;
        const row = this.images.lookup(slot.source.index(), 2);
        return row === null ? slot : rowAt(this.releases, row);
    }

    hasReleases(total: uint32): boolean { return total > this.trivial; }

    projectOrder(this: mut<Instance>, block: NodeId, slots: List<ReleaseSlot>): void {
        let closed: List<ReleaseSlot> | null = null;
        for (let index: uint32 = 0; index < rowCount(slots); index += 1) {
            const slot = rowAt(slots, index);
            const actual = this.release(slot);
            if (closed === null) {
                if (actual === slot) continue;
                closed = createList<ReleaseSlot>();
                for (let prior: uint32 = 0; prior < index; prior += 1) appendRow(closed, rowAt(slots, prior));
            }
            if (actual !== null) appendRow(closed, actual);
        }
        if (closed === null) return;
        if (this.orders === null) this.orders = createList<List<ReleaseSlot> | null>();
        if (this.images.insert(block.index(), 3, rowCount(this.orders)) !== null) throw new Error("Repeated cleanup order");
        appendRow(this.orders, rowCount(closed) === 0 ? null : closed);
    }

    cleanup(block: NodeId, slots: List<ReleaseSlot>): List<ReleaseSlot> | null {
        if (this.orders === null) return slots;
        const row = this.images.lookup(block.index(), 3);
        return row === null ? slots : rowAt(this.orders, row);
    }

    recordTest(this: mut<Instance>, node: NodeId, partition: Partition): void {
        if (this.tests.insert(node.index(), 0, rowCount(this.partitions)) !== null) throw new Error("Repeated type test");
        appendRow(this.partitions, partition);
    }

    partition(node: NodeId): Partition {
        const slot = this.tests.lookup(node.index(), 0);
        if (slot === null) throw new Error("Unprepared partition");
        return rowAt(this.partitions, slot);
    }

    phase(): "Cold" | "Checking" | "Ready" | "Failed" { return this.progress; }

    start(this: mut<Instance>): void {
        if (this.progress !== "Cold") throw new Error("Repeated instance expansion");
        this.progress = "Checking";
    }

    finish(this: mut<Instance>, success: boolean): void {
        if (this.progress !== "Checking") throw new Error("Missing instance expansion");
        this.progress = success ? "Ready" : "Failed";
    }

    publish(this: mut<Instance>, entry: EntryId): void {
        if (this.progress !== "Ready" || this.published !== null) throw new Error("Invalid instance publication");
        this.published = entry;
    }

    entry(): EntryId {
        if (this.published === null) throw new Error("Unpublished instance");
        return this.published;
    }
}

export class Destination {
    readonly declaration: DeclarationId;
    readonly instance: Instance | null;

    constructor(declaration: DeclarationId, instance: Instance | null) {
        this.declaration = declaration;
        this.instance = instance;
    }
}

export class Instances {
    readonly interfaces: Interfaces;
    private keys: PairIndex;
    private requests: List<Instance>;
    private edges: PairIndex;
    private targets: List<Destination>;
    private argumentsCount: uint32;
    private order: OrderedPositions | null;

    constructor() {
        this.interfaces = new Interfaces();
        this.keys = new PairIndex();
        this.requests = createList<Instance>();
        this.edges = new PairIndex();
        this.targets = createList<Destination>();
        this.argumentsCount = 0;
        this.order = null;
    }

    count(): uint32 { return rowCount(this.requests); }

    request(position: uint32): Instance { return rowAt(this.requests, position); }

    annotate(instance: Instance, first: uint32, reports: mut<Reports>): boolean {
        if (first === reports.findingCount()) return true;
        let sites = createList<Span>();
        let current = instance;
        while (true) {
            if (!reports.admitWork("specialization", 1, current.site)) return false;
            appendRow(sites, current.site);
            if (current.caller === 0) return reports.attachRequests(first, sites);
            current = this.request(current.caller - 1);
        }
    }

    find(declaration: DeclarationId, key: uint32): Instance | null {
        const position = this.keys.lookup(declaration.index(), key);
        return position === null ? null : rowAt(this.requests, position);
    }

    register(this: mut<Instances>, declaration: DeclarationId, key: uint32, receiver: TypeId | null, signature: TypeId, bodyResult: TypeId,
        enclosing: Environment | null, environment: Environment, site: Span, caller: Instance | null): Instance {
        const position = rowCount(this.requests);
        if (this.keys.insert(declaration.index(), key, position) !== null) throw new Error("Duplicate instance key");
        const parent = caller === null ? 0 : caller.ordinal;
        if (parent > position) throw new Error("Invalid instance requester");
        const row = new Instance(position + 1, declaration, receiver, signature, bodyResult, enclosing, environment, site, parent);
        const actuals = row.argumentsList();
        if (actuals !== null) this.argumentsCount += actuals.count();
        appendRow(this.requests, row);
        return row;
    }

    retain(this: mut<Instances>, source: Instance | null, node: NodeId, target: Destination): void {
        if (this.edges.insert(source === null ? 0 : source.ordinal, node.index(), rowCount(this.targets)) !== null) throw new Error("Repeated call link");
        appendRow(this.targets, target);
    }

    target(source: Instance | null, node: NodeId): Destination | null {
        const index = this.edges.lookup(source === null ? 0 : source.ordinal, node.index());
        return index === null ? null : rowAt(this.targets, index);
    }

    seal(this: mut<Instances>, reports: mut<Reports>): boolean {
        const count = this.count();
        if (count === 0) return true;
        const site = rowAt(this.requests, 0).site;
        let width: uint32 = 1;
        while (width < count) {
            if (!reports.admitWork("ordering", count, site) || !reports.admitWork("ordering", this.argumentsCount, site)) return false;
            width = nextMergeWidth(width, count);
        }
        this.order = new OrderedPositions(count, (left, right) => {
            const first = rowAt(this.requests, left);
            const second = rowAt(this.requests, right);
            if (first.declaration.index() !== second.declaration.index()) {
                return first.declaration.index() < second.declaration.index() ? -1 : 1;
            }
            const firstOwner = first.receiver === null ? 0 : first.receiver.index();
            const secondOwner = second.receiver === null ? 0 : second.receiver.index();
            if (firstOwner !== secondOwner) return firstOwner < secondOwner ? -1 : 1;
            const firstInputs = first.argumentsList();
            const secondInputs = second.argumentsList();
            if (firstInputs === null || secondInputs === null) return 0;
            for (let index: uint32 = 0; index < firstInputs.count(); index += 1) {
                const one = firstInputs.at(index).index();
                const two = secondInputs.at(index).index();
                if (one !== two) return one < two ? -1 : 1;
            }
            return 0;
        });
        return true;
    }

    ordered(position: uint32): Instance {
        if (this.order === null) throw new Error("Unordered instances");
        return rowAt(this.requests, this.order.at(position));
    }
}
