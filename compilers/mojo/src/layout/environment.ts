import { Host } from "@program/targets/control/bodies";
import type { Input } from "@core/storage/signature";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "@platform/core";
import { createList, appendRow, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Releasing } from "./release.js";
import { plainType } from "./shape.js";
import { PairIndex } from "@base/identity/pair-index";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { ClosureId } from "@core/storage/key";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/publication/select";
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
    private plans: List<CaptureConvention>;
    private positions: PairIndex;
    // By closure and capture: what a call of a function that is called once takes. The function value can also end without a call.
    private taken: PairIndex;
    constructor(selection: Selection) {
        this.plans = createList<CaptureConvention>();
        this.positions = new PairIndex();
        this.taken = new PairIndex();
        this.facts = selection;
    }
    capture(
        this: mut<Environments>,
        program: Program,
        key: ClosureId,
        reads: Uint32Vector,
        changes: Uint32Vector,
        releasing: Releasing,
    ): void {
        const captures: borrow<List<Input>> = this.facts.environment(key);
        let read = false;
        let change = false;
        let planned = false;
        let looped = false;
        let throwing = false;
        for (let i: uint32 = 0; i < rowCount(captures); i += 1) {
            const slot = rowAt(captures, i);
            const type = slot.type;
            const own = slot.content.owned();
            if (own && program.callableOnce(program.closure(key).type)) {
                if (!plainType(program, type) || releasing.has(type)) {
                    this.taken.insert(key.position, i, 1);
                }
            }
            if ((!own && !slot.content.mutable()) || reads.at(type.position) !== 0) {
                read = true;
            }
            if ((!own && slot.content.mutable()) || changes.at(type.position) !== 0) {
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
    kept(id: ClosureId, position: uint32): boolean {
        if (this.taken.lookup(id.position, position) !== null) {
            return true;
        }
        const number = this.facts.facts.bodies.closure(id);
        if (!this.facts.facts.index.body(number)) {
            return false;
        }
        const body = this.facts.body(number, new Host());
        const capture = rowAt(body.signature.captures, position);
        return body.binding(capture).storage.movesOutOfCapture;
    }
    functionObject(type: TypeId, outside: Outside): boolean {
        return outside.gives(type) || !this.facts.facts.environmentFree(type);
    }
}
