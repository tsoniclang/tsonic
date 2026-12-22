import { type TypeId, type TypeRow, type Partition } from "../types/type-rows.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeOrdering, chargeSpecialization } from "../diagnostics/dimensions.js";
import { type NodeList } from "../syntax/node.js";
import { Interfaces } from "./interfaces.js";
import { type InstanceId, instanceKey, type EntryId, type InstanceDomain } from "../base/ids.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { nextMergeWidth, OrderedPositions } from "../base/order.js";
import type { Span } from "../source/span.js";
import { move, Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { type Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import type { Substitutions } from "../types/substitution.js";
import type { ReleaseSlot } from "./release-profile.js";

class ExpansionState implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 3) throw new Error("Invalid expansion state");
        this.code = code;
    }

    same(other: ExpansionState): boolean { return this.code === other.code; }
}

export const queuedExpansion = new ExpansionState(0);
export const activeExpansion = new ExpansionState(1);
export const failedExpansion = new ExpansionState(2);
const checkedExpansion = new ExpansionState(3);

export class Instance {
    readonly id: InstanceId;
    readonly caller: InstanceId | null;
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
    private orders: List<NodeList> | null;
    private trivial: uint32;
    private published: EntryId | null;
    private phase: ExpansionState;

    constructor(id: InstanceId, declaration: DeclarationId, receiver: TypeId | null, signature: TypeId, bodyResult: TypeId,
        enclosing: Environment | null, environment: Environment, site: Span, caller: InstanceId | null) {
        this.images = new PairIndex();
        this.tests = new PairIndex();
        this.partitions = createList<Partition>();
        this.releases = null;
        this.orders = null;
        this.trivial = 0;
        this.published = null;
        this.phase = queuedExpansion;
        this.caller = caller;
        this.id = id;
        this.declaration = declaration;
        this.receiver = receiver;
        this.signature = signature;
        this.bodyResult = bodyResult;
        this.enclosing = enclosing;
        this.environment = environment;
        this.site = site;
    }

    argumentCount(): uint32 {
        return this.environment.owner.position === this.declaration.position ? this.environment.count : 0;
    }

    argument(types: Types, position: uint32): TypeId {
        if (this.environment.owner.position !== this.declaration.position) invalidRange("No instance arguments");
        return types.substitutionArgument(this.environment, position);
    }

    prepare(this: mut<Instance>, types: mut<Types>, substitutions: mut<Substitutions>, type: TypeId,
        reports: mut<Reports>, site: Span): boolean {
        if (!types.open(type) || this.images.lookup(type.position, 0) !== null) return true;
        const outer = this.enclosing === null ? type : substitutions.project(types, this.enclosing, type, reports, site);
        if (outer === null) return false;
        const actual = substitutions.project(types, this.environment, outer, reports, site);
        if (actual === null) return false;
        if (types.open(actual)) throw new Error("Unclosed body type");
        this.images.insert(type.position, 0, actual.position);
        return true;
    }

    type(types: Types, template: TypeId): TypeId {
        if (!types.open(template)) return template;
        const resolved = this.images.lookup(template.position, 0);
        if (resolved === null) throw new Error("Unprepared occurrence type");
        return new Id<TypeRow>(resolved);
    }

    recordIndex(this: mut<Instance>, node: NodeId, value: uint32): void {
        if (this.images.insert(node.position, 1, value) !== null) throw new Error("Repeated fixed index");
    }

    constantIndex(node: NodeId): uint32 | null { return this.images.lookup(node.position, 1); }

    recordRelease(this: mut<Instance>, source: NodeId, slot: ReleaseSlot | null): void {
        if (slot !== null && slot.source.position !== source.position) throw new Error("Crossed release image");
        if (this.releases === null) this.releases = createList<ReleaseSlot | null>();
        if (this.images.insert(source.position, 2, rowCount(this.releases)) !== null) throw new Error("Repeated release image");
        if (slot === null) this.trivial += 1;
        appendRow(this.releases, slot);
    }

    release(slot: ReleaseSlot): ReleaseSlot | null {
        if (this.releases === null) return slot;
        const row = this.images.lookup(slot.source.position, 2);
        return row === null ? slot : rowAt(this.releases, row);
    }

    hasReleases(total: uint32): boolean { return total > this.trivial; }

    projectOrder(this: mut<Instance>, block: NodeId, slots: NodeList): void {
        if (this.releases === null) throw new Error("Missing release images");
        let closed: NodeList | null = null;
        for (let index: uint32 = 0; index < slots.count(); index += 1) {
            const source = slots.at(index);
            const row = this.images.lookup(source.position, 2);
            if (row !== null && rowAt(this.releases, row) === null) {
                if (closed === null) {
                    closed = new IdList<Node>();
                    for (let prior: uint32 = 0; prior < index; prior += 1) closed.append(slots.at(prior));
                }
            } else if (closed !== null) closed.append(source);
        }
        if (closed === null) return;
        if (this.orders === null) this.orders = createList<NodeList>();
        if (this.images.insert(block.position, 3, rowCount(this.orders)) !== null) throw new Error("Repeated cleanup order");
        appendRow(this.orders, move(closed));
    }

    orderIndex(block: NodeId): uint32 | null {
        return this.orders === null ? null : this.images.lookup(block.position, 3);
    }

    orderAt(row: owned<uint32>): borrow<NodeList> {
        if (this.orders === null) invalidRange("Missing projected order");
        return rowAt(this.orders, row);
    }

    recordTest(this: mut<Instance>, node: NodeId, partition: Partition): void {
        if (this.tests.insert(node.position, 0, rowCount(this.partitions)) !== null) throw new Error("Repeated type test");
        appendRow(this.partitions, partition);
    }

    partition(node: NodeId): Partition {
        const slot = this.tests.lookup(node.position, 0);
        if (slot === null) throw new Error("Unprepared partition");
        return rowAt(this.partitions, slot);
    }

    state(): ExpansionState { return this.phase; }

    start(this: mut<Instance>): void {
        if (!this.phase.same(queuedExpansion)) throw new Error("Repeated instance expansion");
        this.phase = activeExpansion;
    }

    finish(this: mut<Instance>, success: boolean): void {
        if (!this.phase.same(activeExpansion)) throw new Error("Missing instance expansion");
        this.phase = success ? checkedExpansion : failedExpansion;
    }

    publish(this: mut<Instance>, entry: EntryId): void {
        if (!this.phase.same(checkedExpansion) || this.published !== null) throw new Error("Invalid instance publication");
        this.published = entry;
    }

    entry(): EntryId {
        if (this.published === null) throw new Error("Unpublished instance");
        return this.published;
    }
}

export class Destination implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly specialization: InstanceId | null;

    constructor(declaration: DeclarationId, specialization: InstanceId | null) {
        this.declaration = declaration;
        this.specialization = specialization;
    }
}

export class Instances {
    interfaces: Interfaces;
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

    state(id: InstanceId | null): ExpansionState {
        return id === null ? queuedExpansion : this.request(id).state();
    }

    request(id: owned<InstanceId>): borrow<Instance> { return rowAt(this.requests, id.position); }

    edit(this: mut<Instances>, id: owned<InstanceId>): mut<Instance> { return editRow(this.requests, id.position); }

    release(id: InstanceId | null, slot: ReleaseSlot | null): ReleaseSlot | null {
        return id === null || slot === null ? slot : this.request(id).release(slot);
    }

    annotate(id: InstanceId, first: uint32, reports: mut<Reports>): boolean {
        if (first === reports.findingCount()) return true;
        let sites = createList<Span>();
        let next = id;
        while (true) {
            const current = this.request(next);
            if (!reports.admitWork(chargeSpecialization, 1, current.site)) return false;
            appendRow(sites, current.site);
            if (current.caller === null) return reports.attachRequests(first, move(sites));
            next = current.caller;
        }
    }

    find(declaration: DeclarationId, key: uint32): InstanceId | null {
        const position = this.keys.lookup(declaration.position, key);
        return position === null ? null : rowAt(this.requests, position).id;
    }

    register(this: mut<Instances>, declaration: DeclarationId, key: uint32, receiver: TypeId | null, signature: TypeId, bodyResult: TypeId,
        enclosing: Environment | null, environment: Environment, site: Span, caller: InstanceId | null): InstanceId {
        const position = rowCount(this.requests);
        if (this.keys.insert(declaration.position, key, position) !== null) throw new Error("Duplicate instance key");
        const id = new Id<InstanceDomain>(position);
        if (caller !== null && caller.position >= position) throw new Error("Invalid instance requester");
        const row = new Instance(id, declaration, receiver, signature, bodyResult, enclosing, environment, site, caller);
        this.argumentsCount += row.argumentCount();
        appendRow(this.requests, move(row));
        return id;
    }

    retain(this: mut<Instances>, source: InstanceId | null, node: NodeId, target: Destination): void {
        if (this.edges.insert(instanceKey(source), node.position, rowCount(this.targets)) !== null) throw new Error("Repeated call link");
        appendRow(this.targets, target);
    }

    target(source: InstanceId | null, node: NodeId): Destination | null {
        const index = this.edges.lookup(instanceKey(source), node.position);
        return index === null ? null : rowAt(this.targets, index);
    }

    seal(this: mut<Instances>, types: Types, reports: mut<Reports>): boolean {
        const count = this.count();
        if (count === 0) return true;
        const site = rowAt(this.requests, 0).site;
        let width: uint32 = 1;
        while (width < count) {
            if (!reports.admitWork(chargeOrdering, count, site) || !reports.admitWork(chargeOrdering, this.argumentsCount, site)) return false;
            width = nextMergeWidth(width, count);
        }
        this.order = new OrderedPositions(count, (left, right) => {
            const first = rowAt(this.requests, left);
            const second = rowAt(this.requests, right);
            if (first.declaration.position !== second.declaration.position) {
                return first.declaration.position < second.declaration.position ? -1 : 1;
            }
            const firstOwner: uint32 = first.receiver === null ? 0 : first.receiver.position;
            const secondOwner: uint32 = second.receiver === null ? 0 : second.receiver.position;
            if (firstOwner !== secondOwner) return firstOwner < secondOwner ? -1 : 1;
            const arity = first.argumentCount();
            if (arity !== second.argumentCount()) throw new Error("Crossed instance arity");
            for (let index: uint32 = 0; index < arity; index += 1) {
                const one = first.argument(types, index).position;
                const two = second.argument(types, index).position;
                if (one !== two) return one < two ? -1 : 1;
            }
            return 0;
        });
        return true;
    }

    ordered(this: mut<Instances>, position: owned<uint32>): mut<Instance> {
        if (this.order === null) throw new Error("Unordered instances");
        return editRow(this.requests, this.order.at(position));
    }
}
