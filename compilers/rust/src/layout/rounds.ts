import type { IdList } from "@base/identity/list";
import { Graph } from "@base/order/graph";
import { Stays } from "@program/targets/control/stays";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Advance, Loop, Produce } from "@core/operations/control";
import { type OperationId, type OperationRow } from "@core/operations/operation";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { Selection } from "@program/targets/selection/selection";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { DeliveryKey } from "@core/storage/key";
import { type List, rowAt, rowCount } from "@platform/list";
import { bothEntries, localBoth, localRequests, requestsOnly, walkOnly } from "../tree/routine.js";
import { forwardRound, runningRound, walkRound } from "../tree/statement.js";
import type { Program } from "@program/rows/program";
import type { Frames } from "@program/targets/control/frames";

// Every transfer must have room for the same inferred type. A tagged
// holder requires the erased sequence or task named by its variant.
export function uniform(code: Verified, result: Id<Slot>, holders: IdList<Slot>): boolean {
    const type = code.body.slot(result).type;
    for (let i: uint32 = 0; i < holders.count(); i += 1) {
        if (!code.body.slot(holders.at(i)).type.same(type)) {
            return false;
        }
    }
    return true;
}

// Keep both entries for a selected value, interface method or public maker.
// Concrete calls add only the forms they need.
function indirect(program: Program, selection: Selection, native: mut<Uint32Vector>): Uint32Vector {
    let uses = zeros(selection.bodies.count);
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const id = rowAt(selection.demand, i).subject;
        if (is<Id<Constant>>(id)) {
            const value = program.value(id);
            if (!is<CallableConstant>(value)) {
                continue;
            }
            const target = value.target;
            if (is<Id<InstanceKey>>(target)) {
                uses.replace(selection.bodies.instance(target), bothEntries);
            }
            if (is<Id<ExternalKey>>(target) && native.count() !== 0 && native.at(target.position) !== 0) {
                native.replace(target.position, requestUse);
            }
        } else if (is<Id<DeliveryKey>>(id)) {
            const methods = program.delivery(id).functions;
            for (let j: uint32 = 0; j < methods.count; j += 1) {
                uses.replace(selection.bodies.instance(program.at(methods, j)), bothEntries);
            }
        }
    }
    for (let i: uint32 = 0; i < selection.bodies.instances; i += 1) {
        if (selection.index.entry(new Id<InstanceKey>(i))) {
            uses.replace(i, bothEntries);
        }
    }
    return move(uses);
}

const unseen: uint32 = 6;
const requestUse: uint32 = 3;

// The entry graph already decides which callers need a request. Only a
// switching call with independent storage needs the maker on that path.
class Switches {
    graph: Graph;
    private from: Uint32Vector;
    private to: Uint32Vector;

    constructor(count: uint32) {
        this.graph = new Graph(count);
        this.from = new Uint32Vector(0xffff_ffff);
        this.to = new Uint32Vector(0xffff_ffff);
    }

    connect(this: mut<Switches>, parent: uint32, maker: uint32, inside: boolean): void {
        this.graph.connect(parent, maker);
        if (inside) {
            return;
        }
        this.from.append(parent);
        this.to.append(maker);
    }

    adapters(requests: Uint32Vector, needed: mut<Uint32Vector>): void {
        for (let i: uint32 = 0; i < this.from.count(); i += 1) {
            if (requests.at(this.from.at(i)) !== 0) {
                needed.replace(this.to.at(i), 1);
            }
        }
    }
}
const erased: uint32 = 4;
const forwarded: uint32 = 5;

// A call that switches with its enclosing producer needs just the
// entries used by that producer. Spread each demand through cycles too.
function propagate(entries: mut<Uint32Vector>, switches: Switches, adapters: mut<Uint32Vector>): void {
    let runs = zeros(entries.count());
    let requests = zeros(entries.count());
    for (let n: uint32 = 0; n < entries.count(); n += 1) {
        const uses = entries.at(n);
        if (uses === bothEntries || uses === walkOnly) {
            runs.replace(n, 1);
        }
        if (uses === bothEntries || uses === requestUse) {
            requests.replace(n, 1);
        }
    }
    switches.graph.spread(runs);
    switches.graph.spread(requests);
    switches.adapters(requests, adapters);
    for (let n: uint32 = 0; n < entries.count(); n += 1) {
        if (runs.at(n) !== 0) {
            entries.replace(n, requests.at(n) !== 0 ? bothEntries : walkOnly);
        } else if (requests.at(n) !== 0) {
            entries.replace(n, requestUse);
        }
    }
}

// An operation belongs to a consuming round only by part 24. Storage is
// separate. The same consumer can receive an unopened or a begun handle.
export class Rounds {
    private starts: Uint32Vector;
    private sources: Uint32Vector;
    private forms: Uint32Vector;
    private producers: Uint32Vector;
    private adapters: Uint32Vector;

    private native: Uint32Vector;

    constructor(program: Program, selection: Selection, frames: Frames, sites: List<uint32>) {
        this.starts = zeros(selection.bodies.count);
        this.sources = new Uint32Vector(0xffff_ffff);
        this.forms = new Uint32Vector(0xffff_ffff);
        let native = zeros(rowCount(sites) === 0 ? 0 : program.externals());
        for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
            native.replace(rowAt(sites, i), unseen);
        }
        this.producers = indirect(program, selection, native);
        this.native = move(native);
        this.adapters = zeros(selection.bodies.count);
        for (let n: uint32 = 0; n < this.producers.count(); n += 1) {
            if (this.producers.at(n) === bothEntries) {
                this.adapters.replace(n, 1);
            }
        }
        let switches = new Switches(selection.bodies.count);
        for (let body: uint32 = 0; body < selection.bodies.count; body += 1) {
            if (!selection.index.body(body)) {
                continue;
            }
            this.makers(program, selection, frames, body, switches);
        }
        propagate(this.producers, switches, this.adapters);
    }

    private reserve(this: mut<Rounds>, code: Verified, body: uint32): uint32 {
        const at = this.starts.at(body);
        if (at !== 0) {
            return at - 1;
        }
        const start = this.sources.count();
        const allOperations = code.body.operationCount();
        const after = start + allOperations;
        this.sources.extend(after);
        this.forms.extend(after);
        this.starts.replace(body, start + 1);
        return start;
    }

    private loops(this: mut<Rounds>, code: Verified, frames: Frames, body: uint32): Uint32Vector {
        let consumers = zeros(0);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!is<Loop>(code.body.row(id).operation) || !frames.walk(body, id, true)) {
                continue;
            }
            const step = code.request(id);
            if (step === null) {
                continue;
            }
            const advance = code.body.row(step).operation;
            if (!is<Advance>(advance) || !is<Produce>(advance.item)) {
                continue;
            }
            const start = this.reserve(code, body);
            if (consumers.count() === 0) {
                consumers = zeros(code.body.slotCount());
            }
            consumers.replace(advance.source.position, 1);
            const source = advance.source.position + 1;
            this.sources.replace(start + id.position, source);
            this.sources.replace(start + step.position, source);
            const yieldId = frames.relay(body, id);
            const mode = yieldId !== null ? forwardRound : frames.walk(body, id, false) ? walkRound : runningRound;
            this.forms.replace(start + step.position, mode);
            if (yieldId !== null) {
                this.forms.replace(start + yieldId.position, forwarded);
            }
        }
        return move(consumers);
    }

    private makers(
        this: mut<Rounds>,
        program: Program,
        selection: Selection,
        frames: Frames,
        body: uint32,
        switches: mut<Switches>,
    ): void {
        const code = selection.bodies.code(program, body);
        const parent = selection.bodies.form(program, body);
        const running = parent.yields && !parent.waits;
        const consumers = this.loops(code, frames, body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (!is<Call>(op)) {
                continue;
            }
            const target = op.target;
            if (is<Id<ExternalKey>>(target) && this.native.count() !== 0 && this.native.at(target.position) !== 0) {
                this.iterator(frames, body, id, target.position, running);
            }
            if (!is<Id<InstanceKey>>(target)) {
                continue;
            }
            const form = program.instance(target).form;
            if (!form.yields) {
                continue;
            }
            const result = op.result;
            let use = bothEntries;
            const inside = frames.inside(body, id);
            const loop = form.waits ? null : frames.traversal(body, id, false);
            const run = !form.waits && running && loop === null ? frames.traversal(body, id, true) : null;
            if (result !== null && (inside || run !== null)) {
                const stays = new Stays(code);
                const holders = stays.holders(result);
                if (uniform(code, result, holders)) {
                    if (loop !== null) {
                        const source = this.source(body, loop);
                        this.sources.replace(this.starts.at(body) - 1 + id.position, source);
                        use = walkOnly;
                    } else if (run !== null && (inside || frames.relay(body, run) !== null)) {
                        // A cycle can forward the same consumer. A changed
                        // item would nest another callback type at every call.
                        const start = this.starts.at(body) - 1;
                        const source = this.source(body, run);
                        this.sources.replace(start + id.position, source);
                        this.forms.replace(start + id.position, runningRound);
                        switches.connect(body, selection.bodies.instance(target), inside);
                        continue;
                    } else if (inside && (form.waits || !consumed(holders, consumers))) {
                        use = requestUse;
                    } else {
                        const start = this.reserve(code, body);
                        this.forms.replace(start + id.position, erased);
                    }
                }
            }
            if (use === bothEntries) {
                this.adapters.replace(target.position, 1);
            }
            const old = this.producers.at(target.position);
            this.producers.replace(target.position, old === 0 || old === use ? use : bothEntries);
        }
    }

    // Only a checked native iterator can offer a concrete Rust walk.
    // A runtime Sequence with a different provider keeps its own protocol.
    private iterator(
        this: mut<Rounds>,
        frames: Frames,
        body: uint32,
        call: OperationId,
        target: uint32,
        running: boolean,
    ): void {
        const loop = frames.traversal(body, call, false);
        const walk = loop === null && running ? frames.traversal(body, call, true) : loop;
        let use = requestUse;
        if (walk !== null) {
            const at = this.starts.at(body) - 1 + call.position;
            const source = this.source(body, walk);
            this.sources.replace(at, source);
            if (loop === null) {
                this.forms.replace(at, runningRound);
            }
            use = loop === null ? bothEntries : walkOnly;
        }
        const old = this.native.at(target);
        this.native.replace(target, old === unseen || old === use ? use : bothEntries);
    }

    nativeEntries(target: uint32): uint32 {
        if (this.native.count() === 0) {
            return requestsOnly;
        }
        const use = this.native.at(target);
        return use === walkOnly || use === bothEntries ? use : requestsOnly;
    }

    consumer(body: uint32): boolean {
        return this.starts.at(body) !== 0;
    }

    producer(body: uint32): uint32 {
        const entries = this.producers.at(body);
        if (this.adapters.at(body) === 0) {
            if (entries === requestUse) {
                return localRequests;
            }
            if (entries === bothEntries) {
                return localBoth;
            }
        }
        return entries === requestUse ? requestsOnly : entries;
    }

    source(body: uint32, id: OperationId): uint32 {
        const start = this.starts.at(body);
        return start === 0 ? 0 : this.sources.at(start - 1 + id.position);
    }

    mode(body: uint32, id: OperationId): uint32 {
        const start = this.starts.at(body);
        return start === 0 ? 0 : this.forms.at(start - 1 + id.position);
    }

    independent(body: uint32, id: OperationId): boolean {
        return this.mode(body, id) === erased;
    }

    forwarding(body: uint32, id: OperationId): boolean {
        return this.mode(body, id) === forwarded;
    }

    locals(body: uint32, code: Verified, outline: Outline): Uint32Vector {
        if (this.starts.at(body) === 0) {
            return zeros(0);
        }
        let slots = zeros(code.body.slotCount());
        // Bind in the innermost callback. A nested traversal still owns
        // its source in the outer one. The item itself arrives as a parameter.
        for (let n: uint32 = 0; n < code.body.slotCount(); n += 1) {
            const slot = code.body.slot(new Id<Slot>(n));
            let block = outline.scope(slot.scope);
            while (block !== 0) {
                const id = new Id<OperationRow>(outline.owner(block) - 1);
                const source = this.source(body, id);
                if (source !== 0 && is<Loop>(code.body.row(id).operation)) {
                    slots.replace(n, source);
                    break;
                }
                block = outline.spot(id).block;
            }
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const source = this.source(body, id);
            if (source === 0) {
                continue;
            }
            const op = code.body.row(id).operation;
            if (is<Advance>(op) && is<Produce>(op.item)) {
                slots.replace(op.item.value.position, source);
            }
        }
        return move(slots);
    }
}

function consumed(holders: IdList<Slot>, consumers: Uint32Vector): boolean {
    if (consumers.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < holders.count(); i += 1) {
        if (consumers.at(holders.at(i).position) !== 0) {
            return true;
        }
    }
    return false;
}
