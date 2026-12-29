import type { List } from "@platform/list";
import type { BindingRef } from "@core/bodies/structure";
import { Host } from "@program/targets/control/bodies";
import { type ClosureKey, type DeliveryKey } from "@core/storage/key";
import { rowCount, rowAt } from "@platform/list";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { pointer } from "./loan.js";
import type { ClosureId } from "@core/storage/key";

import type { Selection } from "@program/targets/control/select";

import { kindCallable, kindInterface, kindTask, steps } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";

import { is, type mut, type borrow, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";

export function environmentName(id: ClosureId): string {
    return concat("Captures", decimal(id.position));
}

// One variant per checked environment. Reachability and representation
// are selected before rendering, independently of the module order.
function ordinary(program: Program, type: TypeId): boolean {
    const result = program.types.kind(program.types.resultType(type));
    return !result.same(kindTask) && !steps(result) && program.types.resultBinding(type).count() === 0;
}

// Only the private synchronous convention is a Rust function pointer.
// The checked supplier set and the reachable ownership graph are shared.
export function functionStorage(program: Program, selected: Selection, type: TypeId): boolean {
    return (
        program.callableOnce(type) ||
        !selected.facts.environmentFree(type) ||
        selected.facts.outside.crosses(type) ||
        !ordinary(program, type)
    );
}

export class Environments {
    variants: PairIndex;
    private inline: Uint32Vector;
    private mutable: Uint32Vector;
    private borrowed: Uint32Vector;
    private adapted: Uint32Vector;
    private transfers: PairIndex;
    private tokens: Uint32Vector;
    private jobSites: PairIndex;
    private independents: PairIndex;
    private namedJobs: PairIndex;
    private workers: PairIndex;
    private scopes: PairIndex;
    suppliers: PairIndex;
    views: PairIndex;

    inherited(type: TypeId): boolean {
        for (let i: uint32 = 0; i < this.views.count(); i += 1) {
            if (this.views.rightAt(i) === type.position) {
                return true;
            }
        }
        return false;
    }

    // Each direct upcast adds a supertrait. A concrete supplier must also
    // implement the parents inherited through intervening contracts.
    private inherit(this: mut<Environments>): void {
        for (let i: uint32 = 0; i < this.views.count(); i += 1) {
            const parent = this.views.leftAt(i);
            const child = this.views.rightAt(i);
            for (let j: uint32 = 0; j < this.views.count(); j += 1) {
                if (this.views.leftAt(j) !== child) {
                    continue;
                }
                const source = this.views.rightAt(j);
                this.views.insert(parent, source, 0);
            }
        }
    }

    constructor(program: Program, selected: Selection) {
        this.transfers = new PairIndex();
        this.tokens = zeros(program.types.count());
        this.jobSites = new PairIndex();
        this.independents = new PairIndex();
        this.namedJobs = new PairIndex();
        this.workers = new PairIndex();
        this.scopes = new PairIndex();
        this.suppliers = new PairIndex();
        this.views = new PairIndex();
        this.variants = new PairIndex();
        this.inline = zeros(selected.facts.bodies.count);
        this.mutable = zeros(program.types.count());
        this.borrowed = zeros(program.types.count());
        this.adapted = zeros(selected.facts.bodies.count);
        const host = new Host();
        for (let i: uint32 = 0; i < rowCount(selected.facts.demand); i += 1) {
            const key = rowAt(selected.facts.demand, i).subject;
            if (is<Id<DeliveryKey>>(key)) {
                const delivery = program.delivery(key);
                const type = delivery.seen;
                const source = delivery.concrete;
                if (!type.same(source) && program.types.kind(source).same(kindInterface))
                    this.views.insert(type.position, source.position, 1);
                continue;
            }
            if (!is<Id<ClosureKey>>(key)) continue;
            const number = selected.facts.bodies.closure(key);
            if (!selected.facts.index.body(number)) continue;
            const body = selected.body(number, host);
            const captures: borrow<List<BindingRef>> = body.signature.captures;
            if (rowCount(captures) === 0) continue;
            const type = program.closure(key).type;
            this.variants.insert(type.position, key.position, 1);
            for (let j: uint32 = 0; j < rowCount(captures); j += 1) {
                const capture = body.binding(rowAt(captures, j));
                if (capture.mutable || capture.mode.mutable() || capture.storage.changedAfterCapture) {
                    this.mutable.replace(type.position, 1);
                    this.workers.insert(number, 1, 1);
                }
                if (
                    pointer(program, capture.type, capture.mode, null) ||
                    selected.facts.contents.containsLoan(capture.type)
                ) {
                    this.scope(number, true);
                    this.borrowed.replace(type.position, 1);
                }
            }
        }
        this.inherit();
        for (let i: uint32 = 0; i < this.suppliers.count(); i += 1) {
            const from = this.suppliers.rightAt(i);
            const to = this.suppliers.leftAt(i);
            if (this.mutable.at(from) !== 0) {
                this.mutable.replace(to, 1);
            }
            if (this.borrowed.at(from) !== 0) {
                this.borrowed.replace(to, 1);
            }
        }
    }

    transfer(this: mut<Environments>, body: uint32, slot: uint32, closure: uint32): void {
        this.transfers.insert(body, slot, 1);
        this.adapted.replace(closure, 1);
    }

    retainIndependent(this: mut<Environments>, type: TypeId, invocation: uint32): void {
        this.independents.insert(type.position, 0, 1);
        this.independents.insert(type.position, invocation + 1, 1);
    }

    mixed(type: TypeId): boolean {
        return this.independents.lookup(type.position, 0) !== null;
    }

    independent(type: TypeId, invocation: uint32): boolean {
        return this.independents.lookup(type.position, invocation + 1) !== null;
    }

    jobSlot(this: mut<Environments>, body: uint32, slot: uint32): void {
        this.transfers.insert(body, slot, 2);
    }

    named(this: mut<Environments>, body: uint32, operation: uint32, input: uint32, constant: uint32): void {
        const next = this.jobSites.count();
        const site = this.jobSites.insert(body, operation, next) ?? next;
        this.namedJobs.insert(site, input, constant);
    }

    namedJob(body: uint32, operation: uint32, input: uint32): uint32 | null {
        const site = this.jobSites.lookup(body, operation);
        return site === null ? null : this.namedJobs.lookup(site, input);
    }

    worker(this: mut<Environments>, body: uint32, exclusive: boolean): void {
        this.adapted.replace(body, 2);
        this.workers.insert(body, 0, exclusive ? 1 : 0);
    }

    bounded(body: uint32): boolean {
        return this.workers.lookup(body, 0) !== null;
    }
    exclusive(body: uint32): boolean {
        return (this.workers.lookup(body, 0) ?? this.workers.lookup(body, 1) ?? 0) === 1;
    }

    scope(this: mut<Environments>, body: uint32, capture: boolean): void {
        this.scopes.insert(body, capture ? 1 : 0, 1);
    }
    lifetime(body: uint32, capture: boolean): boolean {
        return this.scopes.lookup(body, capture ? 1 : 0) !== null;
    }

    job(body: uint32, slot: uint32): boolean {
        return (this.transfers.lookup(body, slot) ?? 0) === 2;
    }
    token(this: mut<Environments>, type: TypeId): void {
        this.tokens.replace(type.position, 1);
    }
    group(type: TypeId): boolean {
        return this.tokens.at(type.position) !== 0;
    }

    transferred(body: uint32, slot: uint32): boolean {
        return this.transfers.lookup(body, slot) !== null;
    }

    nativeEnd(body: uint32): boolean {
        return this.adapted.at(body) === 1;
    }
    stored(body: uint32): boolean {
        return this.adapted.at(body) === 0;
    }
    local(body: uint32): boolean {
        return this.inline.at(body) !== 0;
    }
    changes(type: TypeId): boolean {
        return this.mutable.at(type.position) !== 0;
    }
    borrows(type: TypeId): boolean {
        return this.borrowed.at(type.position) !== 0;
    }
}
