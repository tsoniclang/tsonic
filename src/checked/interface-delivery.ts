import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ReceiverAccess } from "../platform/vocabulary.js";
import { issueCredential } from "../platform/identity.js";
import { InterfaceSupply } from "../check/interfaces.js";
import { type WitnessId } from "../base/ids.js";
import { Error, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { ProgramData } from "./data.js";
import type { DeclarationRef, EntryRef, NodeRef, TypeRef } from "./references.js";
import { receiverAccess } from "./use-fields.js";

class CheckedInterfaceDeliveryFields {
    readonly data: borrow<ProgramData>;
    readonly supply: InterfaceSupply;
    readonly witness: WitnessId | null;

    constructor(data: ProgramData, supply: owned<InterfaceSupply>, witness: owned<WitnessId | null>) {
        this.data = data;
        if (witness === null) {
            this.supply = supply;
        } else {
            const table = data.bodies.interfaces().table(witness);
            this.supply = new InterfaceSupply(supply.site, table.source, table.destination, table.head, supply.access);
        }
        this.witness = witness;
    }
}

export class CheckedInterfaceDelivery {
    private readonly slot: PrivateRecord<CheckedInterfaceDeliveryFields>;

    constructor(data: ProgramData, supply: owned<InterfaceSupply>, witness: owned<WitnessId | null>) {
        this.slot = storeRecord("CheckedInterfaceDelivery", new CheckedInterfaceDeliveryFields(data,
            supply, witness));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    sourceType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        return issueCredential(view.data.refs.type, view.supply.source.position);
    }
    interfaceType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        return issueCredential(view.data.refs.type, view.supply.destination.position);
    }
    claimHead(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        return issueCredential(view.data.refs.node, view.supply.head.position);
    }
    access(): ReceiverAccess {
        return receiverAccess(readRecord(this, this.slot, "CheckedInterfaceDelivery").supply.access);
    }
    closed(): boolean { return readRecord(this, this.slot, "CheckedInterfaceDelivery").witness !== null; }

    slotCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        if (view.witness === null) throw new Error("Open interface delivery");
        return view.data.bodies.interfaces().table(view.witness).count();
    }

    requirementAt(slot: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        if (view.witness === null) throw new Error("Open interface delivery");
        return issueCredential(view.data.refs.declaration, view.data.bodies.interfaces().table(view.witness).at(slot).requirement.position);
    }

    implementationAt(slot: owned<uint32>): EntryRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        if (view.witness === null) throw new Error("Open interface delivery");
        const target = view.data.bodies.interfaces().table(view.witness).at(slot).target;
        return issueCredential(view.data.refs.entry, view.data.bodies.targetEntry(target).position);
    }
}
