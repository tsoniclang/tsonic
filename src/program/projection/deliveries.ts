import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { type DeliveryId, DeliveryKey, InstanceKey } from "../../core/storage/key.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { noArguments, type TypeId, type TypeRange } from "../../types/rows/type-rows.js";

// The functions of an interface in the order of their declaration. Nothing else is declared inside.
export function requirements(bindings: Bindings, owner: DeclarationId): IdList<Declaration> {
    let found = new IdList<Declaration>();
    for (let next = owner.position + 1; next < bindings.count(); next += 1) {
        if (!bindings.syntax().belongsTo(next, owner.position)) break;
        found.append(bindings.declarationAt(next));
    }
    return move(found);
}

export function slotOf(bindings: Bindings, member: DeclarationId): uint32 {
    const owner = bindings.parent(member);
    if (owner === null) throw new Error("Missing interface of a requirement");
    return member.position - owner.position - 1;
}

// What runs for a function of an interface. A method belongs to the class. A function in the source of the language has the
// arguments of the type, such as the `int32` of `int32[]`, as its own.
export function supplier(bindings: Bindings, headers: Headers, method: DeclarationId, concrete: TypeId, own: TypeRange): InstanceKey {
    if (bindings.parent(method) !== null) return new InstanceKey(method, concrete, own, null);
    return new InstanceKey(method, null, headers.types().actuals(concrete), null);
}

// The functions that a claim supplies. A value of an interface has no generic function.
export function implementations(bindings: Bindings, headers: Headers, key: DeliveryKey, claim: NodeId): List<InstanceKey> {
    const members = requirements(bindings, headers.types().nominalOwner(key.seen));
    let found = createList<InstanceKey>();
    for (let slot: uint32 = 0; slot < members.count(); slot += 1) {
        const method = headers.implementation(claim, members.at(slot));
        if (method === null) throw new Error("Unproved interface member");
        appendRow(found, supplier(bindings, headers, method, key.concrete, noArguments));
    }
    return move(found);
}

// The pairs of a class and an interface that bodies build, in the order of their first use. In a template either can be open.
export class Deliveries {
    private known: PairIndex;
    private keys: Table<DeliveryKey, DeliveryKey>;
    private claims: IdList<Node>;

    constructor() {
        this.known = new PairIndex();
        this.keys = new Table<DeliveryKey, DeliveryKey>();
        this.claims = new IdList<Node>();
    }

    count(): uint32 { return this.keys.count(); }
    at(id: DeliveryId): borrow<DeliveryKey, this> { return this.keys.at(id); }

    // Where the class or the type parameter names the interface.
    claim(id: DeliveryId): NodeId { return this.claims.at(id.position); }

    lookup(concrete: TypeId, seen: TypeId): DeliveryId {
        const position = this.known.lookup(concrete.position, seen.position);
        if (position === null) throw new Error("Interface value was not reserved");
        return new Id<DeliveryKey>(position);
    }

    intern(this: mut<Deliveries>, key: DeliveryKey, claim: NodeId): DeliveryId {
        const next = this.count();
        const known = this.known.insert(key.concrete.position, key.seen.position, next);
        if (known !== null) return new Id<DeliveryKey>(known);
        this.keys.append(key);
        this.claims.append(claim);
        return new Id<DeliveryKey>(next);
    }
}
