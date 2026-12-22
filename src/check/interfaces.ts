import { Id } from "../base/id.js";
import { type WitnessId, instanceKey, type InstanceId, type TypeId, type WitnessDomain } from "../base/ids.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { Error, type ImplicitlyCopyable, type borrow, type owned, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { type PassingMode } from "../types/type-rows.js";
import type { Destination } from "./instances.js";

export class InterfaceSupply implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly source: TypeId;
    readonly destination: TypeId;
    readonly head: NodeId;
    readonly access: PassingMode;

    constructor(site: NodeId, source: TypeId, destination: TypeId, head: NodeId, access: PassingMode) {
        this.site = site;
        this.source = source;
        this.destination = destination;
        this.head = head;
        this.access = access;
    }
}

export class WitnessSlot implements ImplicitlyCopyable {
    readonly requirement: DeclarationId;
    readonly signature: TypeId;
    readonly target: Destination;

    constructor(requirement: DeclarationId, signature: TypeId, target: Destination) {
        this.requirement = requirement;
        this.signature = signature;
        this.target = target;
    }
}

export class Witness {
    readonly source: TypeId;
    readonly destination: TypeId;
    readonly head: NodeId;
    private slots: List<WitnessSlot>;
    ready: boolean;
    readonly owner: DeclarationId;

    constructor(source: TypeId, destination: TypeId, head: NodeId, owner: DeclarationId) {
        this.slots = createList<WitnessSlot>();
        this.ready = false;
        this.source = source;
        this.destination = destination;
        this.head = head;
        this.owner = owner;
    }

    count(): uint32 { return rowCount(this.slots); }
    at(position: uint32): WitnessSlot { return rowAt(this.slots, position); }

    append(this: mut<Witness>, slot: WitnessSlot): void {
        if (this.ready || slot.requirement.position !== this.owner.position + 1 + rowCount(this.slots)) {
            throw new Error("Out of order interface requirement");
        }
        appendRow(this.slots, slot);
    }

    implementation(requirement: DeclarationId): Destination {
        const slot = rowAt(this.slots, requirement.position - this.owner.position - 1);
        if (slot.requirement.position !== requirement.position) throw new Error("Crossed interface slot");
        return slot.target;
    }
}

export class Interfaces {
    private positions: PairIndex;
    private supplies: List<InterfaceSupply>;
    private keys: PairIndex;
    private witnesses: List<Witness>;
    private links: PairIndex;

    constructor() {
        this.positions = new PairIndex();
        this.supplies = createList<InterfaceSupply>();
        this.keys = new PairIndex();
        this.witnesses = createList<Witness>();
        this.links = new PairIndex();
    }

    count(): uint32 { return rowCount(this.supplies); }
    at(position: uint32): InterfaceSupply { return rowAt(this.supplies, position); }

    record(this: mut<Interfaces>, supply: InterfaceSupply): void {
        if (this.positions.insert(supply.site.position, 0, rowCount(this.supplies)) !== null) throw new Error("Repeated delivery");
        appendRow(this.supplies, supply);
    }

    rewind(this: mut<Interfaces>, count: uint32): void {
        while (this.count() > count) {
            this.positions.pop();
            popRow(this.supplies);
        }
    }

    supply(site: NodeId): InterfaceSupply | null {
        const position = this.positions.lookup(site.position, 0);
        return position === null ? null : this.at(position);
    }

    tableCount(): uint32 { return rowCount(this.witnesses); }
    table(id: owned<WitnessId>): borrow<Witness> { return rowAt(this.witnesses, id.position); }

    append(this: mut<Interfaces>, id: WitnessId, slot: WitnessSlot): void {
        editRow(this.witnesses, id.position).append(slot);
    }

    finish(this: mut<Interfaces>, id: WitnessId): void {
        editRow(this.witnesses, id.position).ready = true;
    }

    witness(instance: InstanceId | null, site: NodeId): WitnessId | null {
        const key = this.links.lookup(instanceKey(instance), site.position);
        return key === null ? null : new Id<WitnessDomain>(key);
    }

    link(this: mut<Interfaces>, instance: InstanceId | null, site: NodeId, source: TypeId, destination: TypeId,
        head: NodeId, owner: DeclarationId): WitnessId {
        const next = rowCount(this.witnesses);
        // A closed receiver and its declared claim head determine exactly one application.
        const key = this.keys.insert(source.position, head.position, next) ?? next;
        if (key === next) appendRow(this.witnesses, new Witness(source, destination, head, owner));
        const witness = rowAt(this.witnesses, key);
        if (witness.destination.position !== destination.position) throw new Error("Crossed applied interface");
        const previous = this.links.insert(instanceKey(instance), site.position, key);
        if (previous !== null && previous !== key) throw new Error("Crossed delivery");
        return new Id<WitnessDomain>(key);
    }
}
