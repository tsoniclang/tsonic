import type { BindingRef } from "@core/bodies/structure";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ClosureKey, ClosureId } from "@core/storage/key";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/control/select";
import type { SelectedBody, Invocation } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";

export class Environments {
    private readonly facts: borrow<Selection, selection>;
    private blocks: Uint32Vector;
    private ends: Uint32Vector;
    private objects: PairIndex;
    private conventions: PairIndex;
    constructor(selection: Selection) {
        this.blocks = zeros(selection.facts.bodies.count);
        this.ends = zeros(selection.facts.bodies.count);
        this.objects = new PairIndex();
        this.conventions = new PairIndex();
        this.facts = selection;
    }
    capture(this: mut<Environments>, body: SelectedBody): void {
        const key = body.id;
        if (!is<Id<ClosureKey>>(key)) {
            return;
        }
        const captures: borrow<List<BindingRef>> = body.signature.captures;
        if (rowCount(captures) === 0) {
            return;
        }
        for (let i: uint32 = 0; i < rowCount(captures); i += 1) {
            const capture = body.binding(rowAt(captures, i));
            if (capture.storage.escapes || capture.storage.sharedCell || capture.mode.owned()) {
                this.blocks.replace(key.position, 1);
            }
            if (capture.mode.owned() && this.facts.facts.index.release(capture.type)) {
                this.ends.replace(key.position, 1);
            }
        }
    }
    worker(this: mut<Environments>, call: Invocation, input: uint32): void {
        const supplies = rowAt(call.suppliers, input);
        if (supplies === null) {
            return;
        }
        for (let i: uint32 = 0; i < rowCount(supplies); i += 1) {
            const supply = rowAt(supplies, i);
            let flags: uint32 = supply.callExecutor ? 1 : 0;
            if (supply.endExecutor) {
                flags += 2;
            }
            this.conventions.insert(supply.invocation, input, flags);
        }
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
