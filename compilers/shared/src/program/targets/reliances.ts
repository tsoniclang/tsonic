import { sendable, shareable } from "../../names/declarations/standard.js";
import type { ThreadPromise } from "../../types/formation/bounds.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { kindNominal } from "../../types/domains/domains.js";
import { noArguments, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { declaredOwner } from "../../typing/rows/targets.js";
import { inside } from "../types/contents.js";
import type { Layouts } from "../types/layouts.js";

// The types inside of one that has to have a capability, and what each needs.
// If a type only has to be shareable, nobody can call a method that changes it.
class Reliance {
    // Keyed by the type and capability. The value marks a class whose methods need checking.
    private requests: PairIndex;

    constructor(headers: Headers, layouts: Layouts, type: TypeId, send: boolean) {
        this.requests = new PairIndex();
        const types = headers.types();
        this.add(type, send);
        for (let next: uint32 = 0; next < this.count(); next += 1) {
            const outer = this.at(next);
            const kind = types.kind(outer);
            if (kind.same(kindNominal)) {
                const capability = this.whole(next) ? sendable : shareable;
                const promise: borrow<ThreadPromise | null> = types.bounds.promise(
                    types.nominalOwner(outer),
                    capability,
                );
                if (promise !== null) {
                    for (let i: uint32 = 0; i < promise.count(); i += 1) {
                        this.add(types.argument(outer, promise.parameter(i)), promise.capability(i).send);
                    }
                    continue;
                }
                this.requests.replaceAt(next, 1);
            }
            const found = inside(headers, layouts, outer, true);
            const whole = this.whole(next);
            for (let position: uint32 = 0; position < found.count(); position += 1) {
                this.add(found.at(position), whole);
            }
        }
    }

    count(): uint32 {
        return this.requests.count();
    }
    at(position: uint32): TypeId {
        return new Id<TypeRow>(this.requests.leftAt(position));
    }
    whole(position: uint32): boolean {
        return this.requests.rightAt(position) === 1;
    }

    // A transfer proof already includes read methods. A trusted transfer does not.
    checks(position: uint32): boolean {
        return (
            this.requests.valueAt(position) === 1 &&
            (this.whole(position) || (this.requests.lookup(this.requests.leftAt(position), 1) ?? 0) === 0)
        );
    }

    private add(this: mut<Reliance>, type: TypeId, send: boolean): void {
        this.requests.insert(type.position, send ? 1 : 0, 0);
    }
}

// The methods of every class inside of a type with the capability. A generic method stands for all of its applications.
export function reliedMethods(
    bindings: Bindings,
    headers: Headers,
    layouts: Layouts,
    type: TypeId,
    send: boolean,
): List<InstanceKey> {
    const types = headers.types();
    const syntax = bindings.syntax();
    let methods = createList<InstanceKey>();
    const parts = new Reliance(headers, layouts, type, send);
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        if (!parts.checks(position)) {
            continue;
        }
        const part = parts.at(position);
        const owner = types.nominalOwner(part).position;
        for (
            let member = owner + 1;
            member < syntax.definitionCount() && syntax.belongsTo(member, owner);
            member += 1
        ) {
            const id = bindings.declarationAt(member);
            const access = headers.receiverAccess(id);
            if (access === null || (!parts.whole(position) && !access.read())) {
                continue;
            }
            // What a function of a library does with threads is stated about its class.
            const header = headers.at(id);
            if (is<CallableHeader>(header) && header.external !== null) {
                continue;
            }
            const receiver = bindings.typeCount(id) === 0 ? part : declaredOwner(bindings, headers, id);
            appendRow(methods, new InstanceKey(id, receiver, noArguments, null));
        }
    }
    return move(methods);
}
