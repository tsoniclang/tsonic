import { type DeclarationId, type EntryId, type NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { nextMergeWidth, orderedPositions } from "../model/order.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Uint32Vector } from "../platform/uint32-vector.js";
import type { Partition, Types } from "../types/formation.js";
import type { Environment, Substitutions } from "../types/substitution.js";

export class Instance {
    readonly ordinal: uint32;
    readonly declaration: DeclarationId;
    readonly receiver: TypeId;
    readonly signature: TypeId;
    readonly result: TypeId;
    readonly environment: Environment;
    readonly site: Span;
    private images = new PairIndex();
    private tests = new PairIndex();
    private partitions = new List<Partition>();
    private published: EntryId | null = null;

    constructor(ordinal: uint32, declaration: DeclarationId, receiver: TypeId, signature: TypeId, result: TypeId,
        environment: Environment, site: Span) {
        this.ordinal = ordinal;
        this.declaration = declaration;
        this.receiver = receiver;
        this.signature = signature;
        this.result = result;
        this.environment = environment;
        this.site = site;
    }

    prepare(this: mut<Instance>, types: mut<Types>, substitutions: mut<Substitutions>, type: TypeId,
        reports: mut<Reports>, site: Span): boolean {
        if (!types.open(type) || this.images.lookup(type.index(), 0) !== null) return true;
        const actual = substitutions.project(types, this.environment, type, reports, site);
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

    recordTest(this: mut<Instance>, node: NodeId, partition: Partition): void {
        if (this.tests.insert(node.index(), 0, this.partitions.count()) !== null) throw new Error("Repeated type test");
        this.partitions.append(partition);
    }

    partition(node: NodeId): Partition {
        const slot = this.tests.lookup(node.index(), 0);
        if (slot === null) throw new Error("Unprepared partition");
        return this.partitions.at(slot);
    }

    publish(this: mut<Instance>, entry: EntryId): void {
        if (this.published !== null) throw new Error("Repeated instance");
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
    private keys = new PairIndex();
    private requests = new List<Instance>();
    private edges = new PairIndex();
    private targets = new List<Destination>();
    private order: Uint32Vector | null = null;

    count(): uint32 { return this.requests.count(); }

    request(position: uint32): Instance { return this.requests.at(position); }

    find(declaration: DeclarationId, receiver: TypeId): Instance | null {
        const position = this.keys.lookup(declaration.index(), receiver.index());
        return position === null ? null : this.requests.at(position);
    }

    register(this: mut<Instances>, declaration: DeclarationId, receiver: TypeId, signature: TypeId, result: TypeId,
        environment: Environment, site: Span): Instance {
        const position = this.requests.count();
        if (this.keys.insert(declaration.index(), receiver.index(), position) !== null) throw new Error("Duplicate instance key");
        const row = new Instance(position + 1, declaration, receiver, signature, result, environment, site);
        this.requests.append(row);
        return row;
    }

    retain(this: mut<Instances>, source: Instance | null, node: NodeId, target: Destination): void {
        if (this.edges.insert(source?.ordinal ?? 0, node.index(), this.targets.count()) !== null) throw new Error("Repeated call link");
        this.targets.append(target);
    }

    target(source: Instance | null, node: NodeId): Destination | null {
        const index = this.edges.lookup(source?.ordinal ?? 0, node.index());
        return index === null ? null : this.targets.at(index);
    }

    seal(this: mut<Instances>, reports: mut<Reports>): boolean {
        const count = this.count();
        if (count === 0) return true;
        const site = this.requests.at(0).site;
        let width: uint32 = 1;
        while (width < count) {
            if (!reports.admitWork("ordering", count, site)) return false;
            width = nextMergeWidth(width, count);
        }
        this.order = orderedPositions(count, (left, right) => {
            const first = this.requests.at(left);
            const second = this.requests.at(right);
            if (first.declaration.index() !== second.declaration.index()) {
                return first.declaration.index() < second.declaration.index() ? -1 : 1;
            }
            if (first.receiver.index() === second.receiver.index()) return 0;
            return first.receiver.index() < second.receiver.index() ? -1 : 1;
        });
        return true;
    }

    ordered(position: uint32): Instance {
        if (this.order === null) throw new Error("Unordered instances");
        return this.requests.at(this.order.at(position));
    }
}
