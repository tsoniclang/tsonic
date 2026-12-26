import type { Operation } from "@core/operations/operation";
import { localViews } from "./joined.js";
import type { Program } from "@program/rows/program";
import { Call, BuiltInTarget } from "@core/operations/call";
import { builtJoin, builtFind } from "@types/builtins/operations";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { ElementUses } from "@core/bodies/element-uses";
import { Inputs } from "@core/bodies/inputs";
import type { Verified } from "@core/bodies/verified";
import { lateNesting, type Nesting } from "@program/reads/nesting";
import type { TypeContents } from "@program/types/type-contents";
import type { SlotId } from "@core/storage/slot";
import { Borrow, Copy } from "@core/operations/transfer";
import { is, type borrow, move, type uint32 } from "@platform/core";

// Every appended value adds another receiver loan. Count the whole suffix.
export class Uses {
    readonly elements: ElementUses;
    private readonly counts: Uint32Vector;
    private readonly nesting: Nesting | null;

    private readonly views: Uint32Vector | null;

    offset(i: uint32): boolean {
        const views: borrow<Uint32Vector | null> = this.views;
        return views !== null && views.at(i) === 2;
    }

    inferred(i: uint32): boolean {
        const views: borrow<Uint32Vector | null> = this.views;
        return views !== null && views.at(i) !== 0;
    }

    constructor(contents: TypeContents, code: Verified, program: Program, synchronous: boolean) {
        this.elements = new ElementUses(code);
        let joins = false;
        let cuts = false;
        let copy = false;
        let loan = false;
        let counts = zeros(code.body.rows.slots.count());
        let inputs = new Inputs();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (is<Copy>(op) && !op.written) copy = true;
            if (is<Borrow>(op) && op.access.read()) loan = true;
            if (is<Call>(op)) {
                const target = op.target;
                if (is<BuiltInTarget>(target) && target.operation.same(builtJoin)) joins = true;
                if (is<BuiltInTarget>(target) && target.operation.same(builtFind) && op.inputs.count === 2) cuts = true;
            }
            inputs.read(code.body.rows, op);
            for (let j: uint32 = 0; j < inputs.count(); j += 1) {
                const slot = inputs.at(j).slot;
                const count = counts.at(slot.position);
                if (count < 0xffff_ffff) counts.replace(slot.position, count + 1);
            }
        }
        this.views = synchronous && (joins || cuts) ? localViews(program, code, counts, joins, cuts) : null;
        this.counts = move(counts);
        this.nesting = copy && loan ? lateNesting(contents, code) : null;
    }

    nests(id: SlotId): boolean { return this.nesting !== null && this.nesting.nests(id); }
    at(position: uint32): uint32 { return this.counts.at(position); }
}
