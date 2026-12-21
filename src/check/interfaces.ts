import { type DeclarationId, type InstanceId, type NodeId, type TypeId } from "../model/ids.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { ReceiverAccess } from "../types/formation.js";
import type { Destination } from "./instances.js";

export class InterfaceSupply {
    readonly site: NodeId;
    readonly source: TypeId;
    readonly destination: TypeId;
    readonly head: NodeId;
    readonly access: ReceiverAccess;

    constructor(site: NodeId, source: TypeId, destination: TypeId, head: NodeId, access: ReceiverAccess) {
        this.site = site;
        this.source = source;
        this.destination = destination;
        this.head = head;
        this.access = access;
    }
}

export class WitnessSlot {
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
    readonly ordinal: uint32;
    slots: List<WitnessSlot>;
    ready: boolean;
    readonly owner: DeclarationId;

    constructor(source: TypeId, destination: TypeId, head: NodeId, owner: DeclarationId, ordinal: uint32) {
        this.slots = createList<WitnessSlot>();
        this.ready = false;
        this.ordinal = ordinal;
        this.source = source;
        this.destination = destination;
        this.head = head;
        this.owner = owner;
    }

    implementation(requirement: DeclarationId): Destination {
        const slot = rowAt(this.slots, requirement.index() - this.owner.index() - 1);
        if (slot.requirement.index() !== requirement.index()) throw new Error("Crossed interface slot");
        return slot.target;
    }
}

export class Interfaces {
    private readonly positions: PairIndex;
    private supplies: List<InterfaceSupply>;
    private readonly keys: PairIndex;
    private witnesses: List<Witness>;
    private readonly links: PairIndex;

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
        if (this.positions.insert(supply.site.index(), 0, this.count()) !== null) throw new Error("Repeated delivery");
        appendRow(this.supplies, supply);
    }

    rewind(this: mut<Interfaces>, count: uint32): void {
        while (this.count() > count) {
            this.positions.pop();
            popRow(this.supplies);
        }
    }

    supply(site: NodeId): InterfaceSupply | null {
        const position = this.positions.lookup(site.index(), 0);
        return position === null ? null : this.at(position);
    }

    tableCount(): uint32 { return rowCount(this.witnesses); }
    table(ordinal: uint32): Witness { return rowAt(this.witnesses, ordinal); }

    witness(instance: InstanceId | null, site: NodeId): Witness | null {
        const key = this.links.lookup(instance === null ? 0 : instance.key(), site.index());
        return key === null ? null : rowAt(this.witnesses, key);
    }

    link(this: mut<Interfaces>, instance: InstanceId | null, site: NodeId, source: TypeId, destination: TypeId,
        head: NodeId, owner: DeclarationId): mut<Witness> {
        const next = rowCount(this.witnesses);
        // A closed receiver and its declared claim head determine exactly one application.
        const key = this.keys.insert(source.index(), head.index(), next) ?? next;
        if (key === next) appendRow(this.witnesses, new Witness(source, destination, head, owner, key));
        let witness = editRow(this.witnesses, key);
        if (witness.destination.index() !== destination.index()) throw new Error("Crossed applied interface");
        const previous = this.links.insert(instance === null ? 0 : instance.key(), site.index(), key);
        if (previous !== null && previous !== key) throw new Error("Crossed delivery");
        return witness;
    }
}
