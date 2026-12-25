import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { kindMutex, kindNominal, kindShared, kindWeak } from "../../types/domains/domains.js";
import { noArguments, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { declaredOwner } from "../../typing/rows/targets.js";
import { inside } from "../types/contents.js";
import type { Layouts } from "../types/layouts.js";

// The types inside of one that has to have a capability, and what each needs. Behind a `Shared`, a `Weak` or a `Mutex` a
// value has to be sendable. If a type only has to be shareable, nobody can call a method that changes it.
class Reliance {
    private seen: PairIndex;
    types: IdList<TypeRow>;
    private needs: Uint32Vector;

    constructor(headers: Headers, layouts: Layouts, type: TypeId, send: boolean) {
        this.seen = new PairIndex();
        this.types = new IdList<TypeRow>();
        this.needs = new Uint32Vector(0xffff_ffff);
        this.add(type, send);
        for (let next: uint32 = 0; next < this.types.count(); next += 1) {
            const outer = this.types.at(next);
            const found = inside(headers, layouts, outer, true);
            const kind = headers.types().kind(outer);
            const whole = this.whole(next) || kind.same(kindShared) || kind.same(kindWeak) || kind.same(kindMutex);
            for (let position: uint32 = 0; position < found.count(); position += 1) this.add(found.at(position), whole);
        }
    }

    whole(position: uint32): boolean { return this.needs.at(position) === 1; }

    private add(this: mut<Reliance>, type: TypeId, send: boolean): void {
        const need: uint32 = send ? 1 : 0;
        if (this.seen.insert(type.position, need, 0) !== null) return;
        this.types.append(type);
        this.needs.append(need);
    }
}

// The methods of every class inside of a type with the capability. A generic method stands for all of its applications.
export function reliedMethods(bindings: Bindings, headers: Headers, layouts: Layouts, type: TypeId, send: boolean): List<InstanceKey> {
    const types = headers.types();
    const syntax = bindings.syntax();
    let methods = createList<InstanceKey>();
    const parts = new Reliance(headers, layouts, type, send);
    for (let position: uint32 = 0; position < parts.types.count(); position += 1) {
        const part = parts.types.at(position);
        if (!types.kind(part).same(kindNominal)) continue;
        const owner = types.nominalOwner(part).position;
        for (let member = owner + 1; member < syntax.definitionCount() && syntax.belongsTo(member, owner); member += 1) {
            const id = bindings.declarationAt(member);
            const access = headers.receiverAccess(id);
            if (access === null || (!parts.whole(position) && !access.read())) continue;
            // What a function of a library does with threads is stated about its class.
            const header = headers.at(id);
            if (is<CallableHeader>(header) && header.external !== null) continue;
            const receiver = bindings.typeCount(id) === 0 ? part : declaredOwner(bindings, headers, id);
            appendRow(methods, new InstanceKey(id, receiver, noArguments, null));
        }
    }
    return move(methods);
}
