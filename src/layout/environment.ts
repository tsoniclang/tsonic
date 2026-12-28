import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { ClosureBuild } from "@core/operations/build";
import type { ExternalKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { Selection } from "@program/targets/selection/selection";
import { CapturePart, type TypeContents } from "@program/types/type-contents";
import { kindAtomic, kindBoolean, kindCallable, kindShared, kindTask, steps } from "@types/domains/domains";
import { type TypeId, TypeRow } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import type { ClosureId } from "@core/storage/key";
import { is, type mut, type borrow, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";

export function environmentName(id: ClosureId): string { return concat("Captures_", decimal(id.position)); }

export function walks(program: Program, releasing: Releasing, id: ClosureId): boolean {
    const body: borrow<Body> = program.closure(id).code.body;
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.slot(body.at(body.captures, i));
        if (slot.content.owned() && releasing.group(slot.type) !== null) return true;
    }
    return false;
}

// All uses of one arrow share its physical layout. A native link still
// names the runtime handle. A read scalar is a value in the Rust record.
function typed(program: Program, selected: Selection, type: TypeId, releasing: Releasing, driver: boolean): boolean {
    if (selected.contents.group(type) !== null) return false;
    const parts: borrow<TypeContents> = selected.contents;
    for (let cursor = parts.first(type); cursor !== 0; cursor = parts.next(cursor)) {
        const edge = parts.edge(cursor);
        const path = edge.path;
        if (!is<CapturePart>(path) || !selected.index.body(selected.bodies.closure(path.closure))) continue;
        const form = program.closure(path.closure).form;
        const kind = program.types.kind(edge.type);
        const access = edge.access;
        if (form.waits || form.yields || access === null) return false;
        const scalar = kind.numeric() || kind.same(kindBoolean);
        if (access.read() && scalar) continue;
        if (!access.owned() || parts.containsLoan(edge.type) || parts.finish(edge.type)) return false;
        if (!driver) {
            if (releasing.has(edge.type)) return false;
            continue;
        }
        if (releasing.throws(edge.type) || releasing.group(edge.type) !== null) return false;
        if (!scalar && !(kind.same(kindShared) && program.types.kind(program.types.argument(edge.type, 0)).same(kindAtomic))) return false;
    }
    return true;
}

function ordinary(program: Program, type: TypeId): boolean {
    const result = program.types.kind(program.types.resultType(type));
    return !result.same(kindTask) && !steps(result) && program.types.resultBinding(type).count() === 0;
}

// Only the private synchronous convention is a Rust function pointer.
// The checked supplier set and the reachable ownership graph are shared.
export function functionStorage(program: Program, selected: Selection, type: TypeId): boolean {
    return !selected.environmentFree(type) || selected.outside.crosses(type) || !ordinary(program, type);
}

const storedForm: uint32 = 1;
const nativeForm: uint32 = 2;

export class Environments {
    private stored: Uint32Vector;
    private shared: Uint32Vector;
    private transfers: PairIndex;

    constructor(program: Program, selected: Selection, releasing: Releasing) {
        this.transfers = new PairIndex();
        this.stored = zeros(program.types.count());
        this.shared = zeros(selected.bodies.count);
        for (let i: uint32 = 0; i < program.values(); i += 1) {
            const id = new Id<Constant>(i);
            if (!selected.index.constant(id)) continue;
            const value = program.value(id);
            if (is<CallableConstant>(value) && is<Id<ExternalKey>>(value.target)) this.stored.replace(value.type.position, nativeForm);
        }
        for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
            if (!selected.index.body(i)) continue;
            const code = selected.bodies.code(program, i);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.row(id).operation;
                if (is<ClosureBuild>(op) && op.exclusive) this.stored.replace(code.body.slot(op.result).type.position, nativeForm);
            }
        }
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const row = rowAt(selected.demand, i);
            const type = row.subject;
            if (!is<Id<TypeRow>>(type) || row.reason !== "Type" || !program.types.kind(type).same(kindCallable)) continue;
            if (!selected.outside.crosses(type) && typed(program, selected, type, releasing, false)) this.include(program, selected, type);
        }
    }

    // These incoming roots use constructors emitted in the same crate.
    driver(this: mut<Environments>, program: Program, selected: Selection, plan: ExecutorPlan, owner: Releasing): void {
        if (typed(program, selected, plan.resumeType, owner, true)) this.include(program, selected, plan.resumeType);
        if (typed(program, selected, plan.endType, owner, true)) this.include(program, selected, plan.endType);
        if (selected.index.body(selected.bodies.instance(plan.subscribe))) {
            if (typed(program, selected, plan.registerType, owner, true)) this.include(program, selected, plan.registerType);
            if (typed(program, selected, plan.deliverType, owner, true)) this.include(program, selected, plan.deliverType);
        }
    }

    private include(this: mut<Environments>, program: Program, selected: Selection, type: TypeId): void {
        if (this.stored.at(type.position) !== 0) return;
        if (!ordinary(program, type)) return;
        this.stored.replace(type.position, storedForm);
        const parts: borrow<TypeContents> = selected.contents;
        for (let cursor = parts.first(type); cursor !== 0; cursor = parts.next(cursor)) {
            const path = parts.edge(cursor).path;
            if (is<CapturePart>(path)) this.shared.replace(selected.bodies.closure(path.closure), 1);
        }
    }

    transfer(this: mut<Environments>, body: uint32, slot: uint32, closure: uint32): void {
        this.transfers.insert(body, slot, 1);
        this.shared.replace(closure, 1);
    }

    transferred(body: uint32, slot: uint32): boolean { return this.transfers.lookup(body, slot) !== null; }

    typed(type: TypeId): boolean { return this.stored.at(type.position) === storedForm; }
    reference(body: uint32): boolean { return this.shared.at(body) !== 0; }
}
