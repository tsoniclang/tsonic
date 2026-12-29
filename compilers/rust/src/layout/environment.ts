import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { ClosureBuild, Widen } from "@core/operations/build";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { sendable, shareable } from "@names/declarations/standard";
import type { ExternalKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { Selection } from "@program/targets/selection/selection";
import { CapturePart, type TypeContents } from "@program/types/type-contents";
import { kindChar, kindBoolean, kindCallable, kindInterface, kindTask, steps } from "@types/domains/domains";
import { type TypeId, TypeRow } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import type { ClosureId } from "@core/storage/key";
import { is, type mut, type borrow, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";

export function environmentName(id: ClosureId): string {
    return concat("Captures_", decimal(id.position));
}

export function walks(program: Program, releasing: Releasing, id: ClosureId): boolean {
    const body: borrow<Body> = program.closure(id).code.body;
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.slot(body.at(body.captures, i));
        if (slot.content.owned() && releasing.group(slot.type) !== null) {
            return true;
        }
    }
    return false;
}

// All uses of one arrow share its physical layout. A native link still
// names the runtime handle. A read scalar is a value in the Rust record.
const simple: uint32 = 1;
const handle: uint32 = 2;
const checked: uint32 = 3;

function representation(
    program: Program,
    selected: Selection,
    type: TypeId,
    owner: Releasing,
    driver: boolean,
): uint32 {
    const once = program.callableOnce(type);
    let form: uint32 = simple;
    if (!once && (selected.contents.group(type) !== null || !ordinary(program, type))) {
        return 0;
    }
    const parts: borrow<TypeContents> = selected.contents;
    for (let cursor = parts.first(type); cursor !== 0; cursor = parts.next(cursor)) {
        const edge = parts.edge(cursor);
        const path = edge.path;
        if (!is<CapturePart>(path) || !selected.index.body(selected.bodies.closure(path.closure))) {
            continue;
        }
        if (once) {
            return checked;
        }
        const body = program.closure(path.closure).form;
        const kind = program.types.kind(edge.type);
        const access = edge.access;
        if (body.waits || body.yields || access === null) {
            return 0;
        }
        const scalar = kind.numeric() || kind.same(kindChar) || kind.same(kindBoolean);
        if (access.read() && scalar) {
            continue;
        }
        if (!access.owned() || owner.group(edge.type) !== null || parts.containsLoan(edge.type)) {
            return 0;
        }
        if (!driver && (parts.finish(edge.type) || owner.has(edge.type))) {
            return 0;
        }
        if (owner.has(edge.type)) {
            form = checked;
        }
    }
    return form;
}

function ordinary(program: Program, type: TypeId): boolean {
    const result = program.types.kind(program.types.resultType(type));
    return !result.same(kindTask) && !steps(result) && program.types.resultBinding(type).count() === 0;
}

// Only the private synchronous convention is a Rust function pointer.
// The checked supplier set and the reachable ownership graph are shared.
export function functionStorage(program: Program, selected: Selection, type: TypeId): boolean {
    return (
        program.callableOnce(type) ||
        !selected.environmentFree(type) ||
        selected.outside.crosses(type) ||
        !ordinary(program, type)
    );
}

export class Environments {
    private stored: Uint32Vector;
    private shared: Uint32Vector;
    private transfers: PairIndex;
    private tokens: Uint32Vector;
    private jobSites: PairIndex;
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

    constructor(program: Program, selected: Selection, releasing: Releasing) {
        this.transfers = new PairIndex();
        this.tokens = zeros(program.types.count());
        this.jobSites = new PairIndex();
        this.namedJobs = new PairIndex();
        this.workers = new PairIndex();
        this.scopes = new PairIndex();
        this.suppliers = new PairIndex();
        this.views = new PairIndex();
        this.stored = zeros(program.types.count());
        this.shared = zeros(selected.bodies.count);
        for (let i: uint32 = 0; i < program.values(); i += 1) {
            const id = new Id<Constant>(i);
            if (!selected.index.constant(id)) {
                continue;
            }
            const value = program.value(id);
            if (is<CallableConstant>(value) && is<Id<ExternalKey>>(value.target)) {
                this.stored.replace(value.type.position, handle);
            }
        }
        // One arrow can have both a stored producer and a local one
        // whose capture changes. They must agree on the receiver.
        for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
            if (!selected.index.body(i)) {
                continue;
            }
            const code = selected.bodies.code(program, i);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.row(id).operation;
                if (is<Widen>(op) && !op.from.same(op.to)) {
                    const to = program.types.kind(op.to);
                    const from = program.types.kind(op.from);
                    if (to.same(kindCallable) && from.same(kindCallable)) {
                        this.suppliers.insert(op.to.position, op.from.position, 1);
                    }
                    if (to.same(kindInterface) && from.same(kindInterface)) {
                        this.views.insert(op.to.position, op.from.position, 1);
                    }
                }
                if (is<ClosureBuild>(op) && op.exclusive) {
                    const type = program.closure(op.body).type;
                    if (!program.callableOnce(type)) {
                        this.stored.replace(type.position, handle);
                    }
                }
            }
        }
        this.inherit();
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const row = rowAt(selected.demand, i);
            const type = row.subject;
            if (!is<Id<TypeRow>>(type) || row.reason !== "Type" || !program.types.kind(type).same(kindCallable)) {
                continue;
            }
            const qualified = program.threadQualified(type, sendable) || program.threadQualified(type, shareable);
            if (!qualified && !program.callableOnce(type) && selected.outside.crosses(type)) {
                continue;
            }
            this.include(program, selected, type, representation(program, selected, type, releasing, qualified));
        }
    }

    // These incoming roots use constructors emitted in the same crate.
    driver(this: mut<Environments>, program: Program, selected: Selection, plan: ExecutorPlan, owner: Releasing): void {
        this.include(
            program,
            selected,
            plan.resumeType,
            representation(program, selected, plan.resumeType, owner, true),
        );
        this.include(program, selected, plan.endType, representation(program, selected, plan.endType, owner, true));
        if (selected.index.body(selected.bodies.instance(plan.subscribe))) {
            this.include(
                program,
                selected,
                plan.registerType,
                representation(program, selected, plan.registerType, owner, true),
            );
            this.include(
                program,
                selected,
                plan.deliverType,
                representation(program, selected, plan.deliverType, owner, true),
            );
        }
    }

    private include(this: mut<Environments>, program: Program, selected: Selection, type: TypeId, form: uint32): void {
        if (form === 0 || this.stored.at(type.position) !== 0) {
            return;
        }
        this.stored.replace(type.position, form);
        const parts: borrow<TypeContents> = selected.contents;
        for (let cursor = parts.first(type); cursor !== 0; cursor = parts.next(cursor)) {
            const path = parts.edge(cursor).path;
            if (!is<CapturePart>(path)) {
                continue;
            }
            const body = selected.bodies.closure(path.closure);
            if (this.shared.at(body) !== checked) {
                this.shared.replace(body, form);
            }
        }
    }

    transfer(this: mut<Environments>, body: uint32, slot: uint32, closure: uint32): void {
        this.transfers.insert(body, slot, 1);
        this.shared.replace(closure, 1);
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
        this.shared.replace(body, checked);
        this.workers.insert(body, 0, exclusive ? 1 : 0);
    }

    bounded(body: uint32): boolean {
        return this.workers.lookup(body, 0) !== null;
    }
    exclusive(body: uint32): boolean {
        return (this.workers.lookup(body, 0) ?? 0) === 1;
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

    typed(type: TypeId): boolean {
        const form = this.stored.at(type.position);
        return form === simple || form === checked;
    }
    bound(type: TypeId): boolean {
        return this.stored.at(type.position) === checked;
    }
    nativeEnd(body: uint32): boolean {
        return this.shared.at(body) === simple;
    }
    reference(body: uint32): boolean {
        return this.shared.at(body) !== 0;
    }
}
