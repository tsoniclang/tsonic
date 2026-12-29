import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { Body } from "@core/bodies/body";
import type { Instance } from "@core/bodies/function";
import { Fillers } from "@core/bodies/fillers";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import { isTemporary, type Slot } from "@core/storage/slot";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { wholeBacking } from "@program/targets/control/storage";
import type { Selection } from "@program/targets/selection/selection";
import { lendsInput } from "./loan.js";
import { tagged } from "./union.js";

class Delivery implements ImplicitlyCopyable {
    readonly caller: uint32;
    readonly actual: uint32;
    readonly callee: uint32;
    readonly input: uint32;

    constructor(caller: uint32, actual: uint32, callee: uint32, input: uint32) {
        this.caller = caller;
        this.actual = actual;
        this.callee = callee;
        this.input = input;
    }
}

function backed(code: Verified, fillers: Fillers, id: OperationId, slot: Id<Slot>): boolean {
    if (!isTemporary(code.body.slot(slot))) {
        return false;
    }
    const source = fillers.source(slot);
    if (source === null) {
        return false;
    }
    const uses = code.uses(id);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const subject = use.subject;
        if (!is<Id<Slot>>(subject) || !slot.same(subject) || wholeBacking(code, use) === null) {
            continue;
        }
        const grant = code.support(code.at(use.support, 0)).grant;
        return grant !== null && grant.same(source);
    }
    return false;
}

// A direct signature and all its calls must use the same representation.
// Dynamic dispatch and retained loans keep the ordinary loan representation.
class Candidates {
    private blocked: PairIndex;
    private deliveries: List<Delivery>;

    constructor() {
        this.blocked = new PairIndex();
        this.deliveries = createList<Delivery>();
    }

    inspect(this: mut<Candidates>, program: Program, selected: Selection, caller: uint32): void {
        const code: borrow<Verified> = selected.bodies.code(program, caller);
        const fillers = new Fillers(code.body);
        const body: borrow<Body> = code.body;
        for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
            const input = body.at(body.inputs, i);
            if (!fillers.original(input)) {
                this.blocked.insert(caller, input.position, 1);
            }
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const call = body.row(id).operation;
            if (!is<Call>(call)) {
                continue;
            }
            const target = call.target;
            if (!is<Id<InstanceKey>>(target)) {
                continue;
            }
            const callee = selected.bodies.instance(target);
            if (selected.indirectCaller(callee) || selected.index.entry(target) || program.runtimeSource(target)) {
                continue;
            }
            const instance: borrow<Instance> = program.instance(target);
            if (instance.form.waits || instance.form.yields) {
                continue;
            }
            const to: borrow<Body> = instance.code.body;
            for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
                const input = to.at(to.inputs, i);
                const formal = to.slot(input);
                if (
                    !formal.content.read() ||
                    !tagged(program, formal.type) ||
                    lendsInput(program, instance.signature, i)
                ) {
                    continue;
                }
                const actual = body.taken(body.at(call.inputs, i));
                if (
                    is<Id<Slot>>(actual) &&
                    body.slot(actual).type.same(formal.type) &&
                    backed(code, fillers, id, actual)
                ) {
                    appendRow(this.deliveries, new Delivery(caller, actual.position, callee, input.position));
                } else {
                    this.blocked.insert(callee, input.position, 1);
                }
            }
        }
    }

    slots(): PairIndex {
        let slots = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(this.deliveries); i += 1) {
            const row = rowAt(this.deliveries, i);
            if (this.blocked.lookup(row.callee, row.input) !== null) {
                continue;
            }
            slots.insert(row.callee, row.input, 1);
            slots.insert(row.caller, row.actual, 1);
        }
        return move(slots);
    }
}

export function wholeLoans(program: Program, selected: Selection): PairIndex {
    if (program.main === null) {
        return new PairIndex();
    }
    let rows = new Candidates();
    for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
        if (selected.index.body(i)) {
            rows.inspect(program, selected, i);
        }
    }
    return rows.slots();
}
