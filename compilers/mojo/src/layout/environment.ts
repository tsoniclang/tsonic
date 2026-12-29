import { Error, type ImplicitlyCopyable, is, type borrow, type mut, type uint32 } from "@platform/core";
import { createList, appendRow, type List, rowAt, rowCount } from "@platform/list";
import type { Releasing } from "./release.js";
import type { BindingRef } from "@core/bodies/structure";
import type { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ClosureKey, ClosureId } from "@core/storage/key";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/control/select";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";

export class CaptureConvention implements ImplicitlyCopyable {
    readonly reads: boolean;
    readonly changes: boolean;
    readonly planned: boolean;
    readonly looped: boolean;
    readonly throwing: boolean;
    constructor(reads: boolean, changes: boolean, planned: boolean, looped: boolean, throwing: boolean) {
        this.reads = reads;
        this.changes = changes;
        this.planned = planned;
        this.looped = looped;
        this.throwing = throwing;
    }
}

export class Environments {
    private readonly facts: borrow<Selection, selection>;
    private blocks: Uint32Vector;
    private ends: Uint32Vector;
    private plans: List<CaptureConvention>;
    private positions: PairIndex;
    constructor(selection: Selection) {
        this.blocks = zeros(selection.facts.bodies.count);
        this.ends = zeros(selection.facts.bodies.count);
        this.plans = createList<CaptureConvention>();
        this.positions = new PairIndex();
        this.facts = selection;
    }
    capture(
        this: mut<Environments>,
        body: SelectedBody,
        reads: Uint32Vector,
        changes: Uint32Vector,
        releasing: Releasing,
    ): void {
        const key = body.id;
        if (!is<Id<ClosureKey>>(key)) {
            return;
        }
        const captures: borrow<List<BindingRef>> = body.signature.captures;
        let read = false;
        let change = false;
        let planned = false;
        let looped = false;
        let throwing = false;
        for (let i: uint32 = 0; i < rowCount(captures); i += 1) {
            const slot = body.binding(rowAt(captures, i));
            const type = slot.type;
            const own = slot.mode.owned();
            if (slot.storage.escapes || slot.storage.sharedCell || own) {
                this.blocks.replace(key.position, 1);
            }
            if (own && this.facts.facts.index.release(type)) {
                this.ends.replace(key.position, 1);
            }
            if ((!own && !slot.mode.mutable()) || reads.at(type.position) !== 0) {
                read = true;
            }
            if ((!own && slot.mode.mutable()) || changes.at(type.position) !== 0) {
                change = true;
            }
            if (own && releasing.has(type)) {
                planned = true;
                if (this.facts.facts.needsExecutorRelease(type)) {
                    looped = true;
                }
                if (releasing.throws(type)) {
                    throwing = true;
                }
            }
        }
        const next = rowCount(this.plans);
        this.positions.insert(key.position, 0, next);
        appendRow(this.plans, new CaptureConvention(read, change, planned, looped, throwing));
    }
    convention(id: ClosureId): CaptureConvention {
        const position = this.positions.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing selected closure convention");
        }
        return rowAt(this.plans, position);
    }
    needsEnd(id: ClosureId): boolean {
        return this.ends.at(id.position) !== 0;
    }
    block(closure: ClosureId): boolean {
        return this.blocks.at(closure.position) !== 0;
    }
    functionObject(type: TypeId, outside: Outside): boolean {
        return outside.gives(type) || !this.facts.facts.environmentFree(type);
    }
    owned(type: TypeId): boolean {
        return !this.facts.facts.environmentFree(type) && this.facts.facts.index.release(type);
    }
}
