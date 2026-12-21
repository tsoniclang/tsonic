import { type DeclarationId, type NodeId, type TypeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { ReceiverAccess } from "../types/formation.js";
import type { Destination, Instance } from "./instances.js";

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
    readonly slots = new List<WitnessSlot>();
    ready = false;
    readonly owner: DeclarationId;

    constructor(source: TypeId, destination: TypeId, head: NodeId, owner: DeclarationId, ordinal: uint32) {
        this.ordinal = ordinal;
        this.source = source;
        this.destination = destination;
        this.head = head;
        this.owner = owner;
    }

    implementation(requirement: DeclarationId): Destination {
        const slot = this.slots.at(requirement.index() - this.owner.index() - 1);
        if (slot.requirement.index() !== requirement.index()) throw new Error("Crossed interface slot");
        return slot.target;
    }
}

export class Interfaces {
    private readonly positions = new PairIndex();
    private readonly supplies = new List<InterfaceSupply>();
    private readonly keys = new PairIndex();
    private readonly witnesses = new List<Witness>();
    private readonly links = new PairIndex();

    count(): uint32 { return this.supplies.count(); }
    at(position: uint32): InterfaceSupply { return this.supplies.at(position); }

    record(this: mut<Interfaces>, supply: InterfaceSupply): void {
        if (this.positions.insert(supply.site.index(), 0, this.count()) !== null) throw new Error("Repeated delivery");
        this.supplies.append(supply);
    }

    rewind(this: mut<Interfaces>, count: uint32): void {
        while (this.count() > count) {
            this.positions.pop();
            this.supplies.pop();
        }
    }

    supply(site: NodeId): InterfaceSupply | null {
        const position = this.positions.lookup(site.index(), 0);
        return position === null ? null : this.at(position);
    }

    tableCount(): uint32 { return this.witnesses.count(); }
    table(ordinal: uint32): Witness { return this.witnesses.at(ordinal); }

    witness(instance: Instance | null, site: NodeId): Witness | null {
        const key = this.links.lookup(instance?.ordinal ?? 0, site.index());
        return key === null ? null : this.witnesses.at(key);
    }

    link(this: mut<Interfaces>, instance: Instance | null, site: NodeId, source: TypeId, destination: TypeId,
        head: NodeId, owner: DeclarationId): Witness {
        const next = this.witnesses.count();
        // A closed receiver and its declared claim head determine exactly one application.
        const key = this.keys.insert(source.index(), head.index(), next) ?? next;
        if (key === next) this.witnesses.append(new Witness(source, destination, head, owner, key));
        const witness = this.witnesses.at(key);
        if (witness.destination.index() !== destination.index()) throw new Error("Crossed applied interface");
        const previous = this.links.insert(instance?.ordinal ?? 0, site.index(), key);
        if (previous !== null && previous !== key) throw new Error("Crossed delivery");
        return witness;
    }
}
