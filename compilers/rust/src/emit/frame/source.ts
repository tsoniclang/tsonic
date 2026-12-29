import { jointActivation } from "@program/targets/control/storage";
import { textWalks, type TextWalks } from "@program/reads/text-walks";
import { Choices } from "./choices.js";
import { PairIndex } from "@base/identity/pair-index";
import { construction } from "@program/reads/construction";
import { guard, type LoopGuard } from "@program/reads/guard";
import { kindChar, kindBoolean } from "@types/domains/domains";
import { compareText, PlainSubject } from "@types/domains/operators";
import { builtByteCount, builtIsEmpty, builtSlice } from "@types/builtins/operations";
import { uniform } from "../../layout/rounds.js";
import {
    directSequence,
    immediateTask,
    pinTask,
    pinSequence,
    pinAsyncSequence,
    runningRound,
    runningLocal,
    runningIndependent,
} from "../../tree/statement.js";
import { Stays } from "@program/targets/control/stays";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import type { Layout } from "../../layout/layout.js";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { late, nesting, Site, type Original, type Nesting } from "@program/reads/nesting";
import { type Action, Caller, Possible } from "@core/bodies/release";
import { Value } from "@core/bodies/ways";
import { ScalarConstant } from "@core/storage/constant";
import type { OperationId, Operation, OperationRow } from "@core/operations/operation";
import { Bound, below, Arithmetic, Compare, Unary, Not, Convert, Test, Find } from "@core/operations/compute";
import { Advance, Await, Choose, Leave, Produce, ReturnExit } from "@core/operations/control";
import { Begin, Widen } from "@core/operations/build";
import type { Releasing } from "@program/targets/releasing";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import { BuiltInTarget, Call, ValueTarget } from "@core/operations/call";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Program } from "@program/rows/program";
import { Callee, usePut, type Use, type Verified } from "@core/bodies/verified";
import type { CallSignature } from "@core/storage/signature";
import { InputSlot, isLocal, isResult, isTemporary, type Slot } from "@core/storage/slot";
import { ElementStep, FieldStep, TargetStep, type Place, type PlaceId, type PlaceRoot } from "@core/storage/place";
import { lendsInput } from "../../layout/loan.js";
import { wholeSlot, type Fillers } from "@core/bodies/fillers";
import { Error, is, move, type borrow, type origins, type mut, type uint32 } from "@platform/core";

// A grant is per operand. The Rust tree records its inverse only for a
// single-use result whose storage is a scalar expression. Other values
// keep their names, in particular a pending result or a checked failure.
function scalar(operation: Operation): boolean {
    return is<Arithmetic | Unary | Convert | Not | Compare>(operation);
}

function scalarValue(program: Program, slot: Slot): boolean {
    const kind = program.types.kind(slot.type);
    return !slot.content.mutable() && (kind.numeric() || kind.same(kindChar) || kind.same(kindBoolean));
}

function scalarCall(program: Program, code: Verified, layout: Layout, call: Call): boolean {
    const target = call.target;
    const result = call.result;
    if (!is<Id<InstanceKey>>(target) || result === null || layout.selection.failures.body(target.position)) {
        return false;
    }
    const form = program.instance(target).form;
    if (form.waits || form.yields || !scalarValue(program, code.body.slot(result))) {
        return false;
    }
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        const input = code.body.taken(code.body.at(call.inputs, i));
        if (is<Id<Slot>>(input)) {
            if (!scalarValue(program, code.body.slot(input))) {
                return false;
            }
        } else if (!is<ScalarConstant>(program.value(input))) {
            return false;
        }
    }
    return true;
}

// The handoff to Leave and the use in the emitted return coincide
// only on a direct route. Keep the result saved over any action.
function directReturn(code: Verified, id: OperationId, slot: Id<Slot>): boolean {
    const op = code.body.row(id).operation;
    if (!is<Leave>(op) || !is<ReturnExit>(op.exit)) {
        return false;
    }
    const starts = code.starts(id);
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const answer = code.answer(code.at(starts, i));
        if (!is<Possible>(answer)) {
            continue;
        }
        const route = code.route(answer.route);
        const exit = route.to;
        if (route.first !== null || !is<Caller>(exit)) {
            return false;
        }
        const result = exit.result;
        if (!is<Value>(result) || !result.slot.same(slot)) {
            return false;
        }
        found = true;
    }
    return found;
}

// For a granted call input keep the original address in read slots all
// the way through its conversions. Materialize any physical end instead.
function lend(code: Verified, answers: Nesting, ends: Releasing, source: Original, slots: mut<Operands>): void {
    const copy = code.body.row(source.copy).operation;
    if (!is<Copy>(copy) || ends.has(code.body.slot(copy.result).type)) {
        return;
    }
    for (let i: uint32 = 0; i < source.via.count; i += 1) {
        const op = code.body.row(answers.via(source.via, i)).operation;
        if (is<Widen>(op) && ends.has(op.to)) {
            return;
        }
        if (is<Borrow>(op) && slots.whole.at(op.result.position) !== 0) {
            // A widening needs its newly built enum. A loan of an arm
            // cannot supply a reference to a containing enum either.
            if (source.via.count !== 1) {
                return;
            }
            const path = code.body.place(source.place);
            const root = path.root;
            if (
                is<Id<Slot>>(root) &&
                path.steps.count === 1 &&
                code.body.slot(root).content.read() &&
                is<TargetStep>(code.body.step(code.body.at(path.steps, 0))) &&
                slots.whole.at(root.position) === 0
            ) {
                return;
            }
            slots.whole.replace(copy.result.position, 1);
        }
    }
    const origin = source.place.position + 1;
    slots.loans.replace(copy.result.position, origin);
    for (let i: uint32 = 0; i < source.via.count; i += 1) {
        const op = code.body.row(answers.via(source.via, i)).operation;
        if (is<Widen>(op)) {
            slots.loans.replace(op.result.position, origin);
        }
        if (is<Borrow>(op)) {
            slots.loans.replace(op.result.position, origin);
        }
    }
}

// Presence and retained loans both have a single source granted by shared.
// Keep its representation on every binding that delivers the value.
function markChain(
    code: Verified,
    fillers: Fillers,
    search: Id<Slot>,
    root: PlaceRoot,
    slots: mut<Uint32Vector>,
): void {
    let current = root;
    let chain = new IdList<Slot>();
    while (is<Id<Slot>>(current)) {
        chain.append(current);
        if (current.same(search)) {
            for (let i: uint32 = 0; i < chain.count(); i += 1) {
                slots.replace(chain.at(i).position, 1);
            }
            return;
        }
        const source = fillers.only(current);
        if (is<Write>(source)) {
            const input = source.value;
            if (!is<Id<Slot>>(input)) {
                return;
            }
            current = input;
        } else if (is<Borrow | Copy | Move>(source)) {
            const place = is<Borrow>(source) ? source.place : is<Copy>(source) ? source.place : source.place;
            current = code.body.place(place).root;
        } else {
            return;
        }
    }
}

class Operands {
    readonly body: uint32;
    callsSelf: boolean;
    addresses: Uint32Vector;
    producers: Uint32Vector;
    loans: Uint32Vector;
    whole: Uint32Vector;
    measured: Uint32Vector;

    constructor(count: uint32, body: uint32, whole: PairIndex) {
        this.body = body;
        this.callsSelf = false;
        this.addresses = zeros(count);
        this.producers = zeros(count);
        this.loans = zeros(count);
        let selected = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (whole.lookup(body, i) !== null) {
                selected.replace(i, 1);
            }
        }
        this.whole = move(selected);
        this.measured = zeros(count);
    }

    // Both links must have sole-use placement. The fallible operation
    // stays at Slice, with the usual position inputs and failure route.
    measure(this: mut<Operands>, code: Verified, answers: Nesting, id: OperationId): void {
        const loan = code.body.row(id).operation;
        if (!is<Borrow>(loan) || !loan.access.read()) {
            return;
        }
        const path = code.body.place(loan.place);
        const root = path.root;
        if (!is<Id<Slot>>(root) || path.steps.count !== 0) {
            return;
        }
        const reads = code.uses(id);
        for (let i: uint32 = 0; i < reads.count; i += 1) {
            const use = code.use(code.at(reads, i));
            const at = answers.at(new Site(id, use.order));
            if (at === null || !at.here) {
                continue;
            }
            const slice = code.body.row(at.producer).operation;
            if (!is<Call>(slice) || slice.inputs.count !== 3) {
                continue;
            }
            const target = slice.target;
            const value = slice.result;
            if (
                !is<BuiltInTarget>(target) ||
                !target.operation.same(builtSlice) ||
                value === null ||
                !value.same(root)
            ) {
                continue;
            }
            this.measured.replace(value.position, 1);
            this.measured.replace(loan.result.position, 1);
        }
    }

    // An address operand needs its own storage. A use of the referent
    // alone can share the original fixed place.
    visit(this: mut<Operands>, code: Verified, use: Use): void {
        const subject = use.subject;
        if (is<Id<Slot>>(subject) && !use.action.same(usePut)) {
            this.addresses.replace(subject.position, 1);
        }
        if (!is<Id<Place>>(subject)) {
            return;
        }
        const place = code.body.place(subject);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return;
        }
        if (place.steps.count !== 1 || !is<TargetStep>(code.body.step(code.body.at(place.steps, 0)))) {
            this.addresses.replace(root.position, 1);
        }
    }
}

// The call may observe the original place. Moving the intermediate
// address also needs a placement from the Copy to this exact Borrow.
function forwarding(code: Verified, answers: Nesting, loan: OperationId, source: Original): boolean {
    if (source.via.count !== 1 || !answers.via(source.via, 0).same(loan) || code.fails(source.copy)) {
        return false;
    }
    const uses = code.uses(loan);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const at = answers.at(new Site(loan, use.order));
        if (at !== null && at.here && at.producer.same(source.copy)) {
            return true;
        }
    }
    return false;
}

function inputs(
    code: Verified,
    answers: Nesting,
    layout: Layout,
    program: Program,
    slots: mut<Operands>,
): Uint32Vector {
    let sites = zeros(code.body.operationCount());
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const uses = code.uses(new Id<Action>(i));
        for (let j: uint32 = 0; j < uses.count; j += 1) {
            slots.visit(code, code.use(code.at(uses, j)));
        }
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = code.body.row(id).operation;
        if (
            is<Call>(operation) &&
            is<Id<InstanceKey>>(operation.target) &&
            layout.selection.bodies.instance(operation.target) === slots.body
        ) {
            slots.callsSelf = true;
        }
        if (is<Advance>(operation) && is<Produce>(operation.item)) {
            slots.producers.replace(operation.source.position, 1);
        }
        let suffix = scalar(operation) || is<Choose | Write | Call | Leave>(operation);
        const reads = code.uses(id);
        for (let j = reads.count; j > 0; j -= 1) {
            const read = code.use(code.at(reads, j - 1));
            slots.visit(code, read);
            const at = answers.at(new Site(id, read.order));
            if (is<Compare>(operation) && at !== null) {
                const subject = operation.subject;
                const source = at.original;
                if (
                    is<PlainSubject>(subject) &&
                    subject.same(compareText) &&
                    source !== null &&
                    source.via.count === 0
                ) {
                    lend(code, answers, layout.releasing, source, slots);
                }
            }
            if (is<Call>(operation) && at !== null) {
                const target = operation.target;
                if (
                    at.here &&
                    is<BuiltInTarget>(target) &&
                    (target.operation.same(builtByteCount) || target.operation.same(builtIsEmpty))
                ) {
                    slots.measure(code, answers, at.producer);
                }
                const original = at.original;
                if (original !== null) {
                    lend(code, answers, layout.releasing, original, slots);
                }
            }
            if (read.action.same(usePut) || !suffix || at === null || !at.here) {
                continue;
            }
            const producer = at.producer;
            const made = code.body.row(producer).operation;
            const address = is<Call>(operation) && !is<BuiltInTarget>(operation.target) && is<Borrow>(made);
            let plain = scalar(made) || is<Test>(made);
            if (is<Write>(made)) {
                plain = is<Choose | Leave>(operation);
            }
            if (is<Call>(made)) {
                plain = !is<Leave>(operation) && scalarCall(program, code, layout, made);
            }
            if (is<Copy>(made)) {
                const slot = code.body.slot(made.result);
                plain = scalarValue(program, slot) && !layout.releasing.has(slot.type);
            }
            if ((!address && !plain) || code.fails(producer)) {
                suffix = false;
                continue;
            }
            sites.replace(producer.position, id.position + 1);
            const source = at.original;
            if (
                address &&
                source !== null &&
                is<Callee>(read.recipient) &&
                read.until.count === 0 &&
                forwarding(code, answers, producer, source)
            ) {
                sites.replace(source.copy.position, producer.position + 1);
            }
        }
    }
    return move(sites);
}

// A tagged holder has a fixed Rust payload type. Only a whole chain of
// ordinary handles can infer the local future type of a contained maker.
function framesAt(program: Program, layout: Layout, body: uint32, code: Verified, stays: Stays): Uint32Vector {
    const waiting = layout.selection.bodies.form(program, body).waits;
    let slots = zeros(code.body.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<Await>(op)) {
            // Rust resumes inline on Poll::Ready, including nested grants.
            const pair = layout.immediate.at(body, id);
            if (pair === null) {
                continue;
            }
            const maker = code.body.row(pair.call).operation;
            if (!is<Call>(maker)) {
                throw new Error("Expected a task call");
            }
            const result = maker.result;
            if (result === null) {
                throw new Error("Expected an immediate task result");
            }
            const chain = stays.holders(result);
            for (let i: uint32 = 0; i < chain.count(); i += 1) {
                slots.replace(chain.at(i).position, immediateTask);
            }
            slots.replace(result.position, immediateTask);
            continue;
        }
        const inside = layout.frames.inside(body, id);
        const switches = layout.rounds.mode(body, id) === runningRound;
        if (!is<Call>(op)) {
            continue;
        }
        const target = op.target;
        const result = op.result;
        if (is<Id<ExternalKey>>(target) && result !== null && layout.rounds.source(body, id) !== 0) {
            const holders = stays.holders(result);
            for (let i: uint32 = 0; i < holders.count(); i += 1) {
                slots.replace(holders.at(i).position, 1);
            }
            slots.replace(result.position, switches ? runningIndependent : directSequence);
            continue;
        }
        if ((!inside && !switches) || layout.rounds.independent(body, id)) {
            continue;
        }
        if (!is<Id<InstanceKey>>(target)) {
            continue;
        }
        const form = program.instance(target).form;
        if (result === null || (!form.yields && !waiting)) {
            continue;
        }
        const holders = stays.holders(result);
        if (!uniform(code, result, holders)) {
            continue;
        }
        const producer = switches
            ? inside
                ? runningLocal
                : runningIndependent
            : layout.rounds.source(body, id) !== 0
              ? directSequence
              : form.waits
                ? pinAsyncSequence
                : pinSequence;
        for (let i: uint32 = 0; i < holders.count(); i += 1) {
            slots.replace(holders.at(i).position, 1);
        }
        slots.replace(result.position, form.yields ? producer : pinTask);
    }
    return move(slots);
}

// The bounds stay at their original operations. Only the two literal
// addresses of a single owned list are formed together at the call.
function directElement(code: Verified, fillers: Fillers, input: Id<Slot>): Id<Slot> | null {
    const borrow = fillers.waitingLoan(input);
    if (borrow === null) {
        return null;
    }
    const path = code.body.place(borrow.place);
    const root = path.root;
    if (!is<Id<Slot>>(root) || !isLocal(code.body.slot(root)) || path.steps.count !== 1) {
        return null;
    }
    const step = code.body.step(code.body.at(path.steps, 0));
    if (!is<ElementStep>(step) || is<Id<Slot>>(step.index)) {
        return null;
    }
    const position = step.bound;
    if (position !== null) {
        const bound = code.body.row(new Id<OperationRow>(position)).operation;
        if (!is<Bound>(bound) || bound.acknowledged || !bound.comparison.same(below)) {
            return null;
        }
    }
    return root;
}

function jointOperands(
    program: Program,
    code: Verified,
    fillers: Fillers,
    id: OperationId,
    pairs: mut<PairIndex>,
): void {
    const call = code.body.row(id).operation;
    if (!is<Call>(call) || call.inputs.count !== 2) {
        return;
    }
    const target = call.target;
    if (!is<Id<InstanceKey>>(target) || !jointActivation(code, fillers, id, 0, 1)) {
        return;
    }
    const form = program.instance(target).form;
    const signature = program.instance(target).signature;
    if (form.waits || form.yields || lendsInput(program, signature, 0) || lendsInput(program, signature, 1)) {
        return;
    }
    const a = code.body.taken(code.body.at(call.inputs, 0));
    const b = code.body.taken(code.body.at(call.inputs, 1));
    if (!is<Id<Slot>>(a) || !is<Id<Slot>>(b)) {
        return;
    }
    const first = directElement(code, fillers, a);
    const second = directElement(code, fillers, b);
    if (first === null || second === null || !first.same(second)) {
        return;
    }
    pairs.insert(a.position, 0, first.position);
    pairs.insert(b.position, 0, second.position);
}

export class Uses {
    readonly joint: PairIndex;
    readonly body: uint32;
    readonly choices: Choices;
    readonly walks: TextWalks;
    readonly stays: origins<Stays, code>;
    private readonly framesAt: Uint32Vector;
    private readonly fillers: borrow<Fillers, fillers>;

    private readonly runs: PairIndex;
    private readonly placement: Nesting;
    private readonly presence: Uint32Vector;
    private readonly consumers: Uint32Vector;
    private readonly slots: Operands;

    constructor(fillers: Fillers, code: Verified, program: Program, layout: Layout, body: uint32) {
        this.body = body;
        const stays = new Stays(code);
        this.walks = textWalks(program, code);
        this.framesAt = framesAt(program, layout, body, code, stays);
        const receiver = layout.selection.bodies.form(program, body).receiver;
        const placement = nesting(code, late);
        let presence = zeros(code.body.slotCount());
        let runs = new PairIndex();
        let joint = new PairIndex();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Call>(op)) {
                jointOperands(program, code, fillers, id, joint);
            }
            if (is<Find>(op) || (is<Call>(op) && is<BuiltInTarget>(op.target))) {
                const observer = placement.presence(program, code, id);
                const result = is<Find>(op) ? op.result : is<Call>(op) ? op.result : null;
                if (observer !== null && result !== null) {
                    const test = code.body.row(observer).operation;
                    if (is<Test>(test)) {
                        markChain(code, fillers, result, code.body.place(test.place).root, presence);
                    } else if (is<Call>(test)) {
                        const input = code.body.taken(code.body.at(test.inputs, 0));
                        if (is<Id<Slot>>(input)) {
                            markChain(code, fillers, result, input, presence);
                        }
                    }
                }
            }
            if (!is<Begin>(op) || (receiver !== null && receiver.same(op.result))) {
                continue;
            }
            const run = construction(program, code, stays.outline, id);
            if (run === null) {
                continue;
            }
            runs.insert(id.position, 0, run.count());
            for (let i: uint32 = 0; i < run.count(); i += 1) {
                const store = run.at(i);
                runs.insert(store.operation.position, 1, store.field);
            }
        }
        this.joint = move(joint);
        this.runs = move(runs);
        this.stays = move(stays);
        this.fillers = fillers;
        this.presence = move(presence);
        this.choices = new Choices(program, code, this.stays.outline, placement);
        let slots = new Operands(code.body.slotCount(), body, layout.whole);
        this.consumers = inputs(code, placement, layout, program, slots);
        this.slots = move(slots);
        this.placement = move(placement);
    }

    callsSelf(): boolean {
        return this.slots.callsSelf;
    }

    localFrame(position: uint32): uint32 {
        return this.framesAt.count() === 0 ? 0 : this.framesAt.at(position);
    }

    producer(slot: Id<Slot>): boolean {
        return this.slots.producers.at(slot.position) !== 0;
    }

    binds(slot: Id<Slot>, id: OperationId): boolean {
        const source = this.fillers.source(slot);
        if (source === null || !source.same(id)) {
            return false;
        }
        // A Scope emits directly into its containing Rust block.
        let block = this.stays.outline.spot(id).block;
        while (block !== 0 && this.stays.outline.scopeOf(block) !== null) {
            const parent = new Id<OperationRow>(this.stays.outline.owner(block) - 1);
            block = this.stays.outline.spot(parent).block;
        }
        return block === 0;
    }

    fieldsAt(begin: OperationId): uint32 | null {
        return this.runs.lookup(begin.position, 0);
    }

    literalField(write: OperationId): uint32 | null {
        return this.runs.lookup(write.position, 1);
    }

    condition(code: Verified, loop: OperationId): LoopGuard | null {
        return guard(code, this.placement, loop);
    }

    spares(id: OperationId): boolean {
        return this.placement.spares(id);
    }

    placedStore(program: Program, code: Verified, id: OperationId, row: Write): boolean {
        if (!this.nested(id)) {
            return false;
        }
        const target = wholeSlot(code.body, row.place);
        if (target === null) {
            return false;
        }
        const producer = this.fillers.source(target);
        if (producer === null || !producer.same(id)) {
            return false;
        }
        const slot = code.body.slot(target);
        if (isTemporary(slot)) {
            return true;
        }
        if (!isResult(slot) || !scalarValue(program, slot) || !slot.content.owned()) {
            return false;
        }
        return directReturn(code, new Id<OperationRow>(this.consumers.at(id.position) - 1), target);
    }

    // Count towards the outer use. Every chain is split before the printer
    // reaches its expression depth budget. No operation order is inferred.
    nested(id: OperationId): boolean {
        let next = this.consumers.at(id.position);
        if (next === 0) {
            return false;
        }
        for (let depth: uint32 = 1; depth < 100; depth += 1) {
            next = this.consumers.at(next - 1);
            if (next === 0) {
                return true;
            }
        }
        return false;
    }

    // The indirect call reads its callable. Its environment can still change.
    placedCallee(code: Verified, row: Borrow): boolean {
        const id = this.fillers.source(row.result);
        if (id === null || !this.nested(id)) {
            return false;
        }
        const consumer = code.body.row(new Id<OperationRow>(this.consumers.at(id.position) - 1)).operation;
        if (!is<Call>(consumer) || !is<ValueTarget>(consumer.target)) {
            return false;
        }
        const slot = consumer.target.callee;
        return is<Id<Slot>>(slot) && slot.same(row.result) && this.plainRoot(code, row.place, false, false) !== null;
    }

    // A fixed place is either the complete local or a field path from
    // that local or a stable input. A stored address is a different use.
    fixed(program: Program, code: Verified, id: OperationId): Id<Slot> | null {
        const row = code.body.row(id).operation;
        if (is<Borrow>(row)) {
            const owner = this.joint.lookup(row.result.position, 0);
            if (owner !== null) {
                return new Id<Slot>(owner);
            }
            if (this.slots.addresses.at(row.result.position) !== 0 || !this.fillers.waits(row.result)) {
                return null;
            }
        } else if (is<Copy>(row)) {
            if (!this.original(row.result.position) || !this.nested(id)) {
                return null;
            }
            const borrow = this.consumers.at(id.position) - 1;
            const index = this.consumers.at(borrow);
            if (index === 0) {
                return null;
            }
            const call = code.body.row(new Id<OperationRow>(index - 1)).operation;
            if (!is<Call>(call) || !is<Id<InstanceKey>>(call.target)) {
                return null;
            }
            const form = program.instance(call.target).form;
            if (form.waits || form.yields) {
                return null;
            }
        } else {
            return null;
        }
        const root = this.plainRoot(code, is<Borrow>(row) ? row.place : row.place, is<Borrow>(row), false);
        if (root !== null && is<InputSlot>(code.body.slot(root).role) && !this.fillers.original(root)) {
            return null;
        }
        return root;
    }

    // Reuse the checked position, never the computation that filled it.
    private savedIndex(code: Verified, step: ElementStep): boolean {
        const index = step.index;
        const bound = step.bound;
        if (!is<Id<Slot>>(index) || bound === null) {
            return false;
        }
        const check = code.body.row(new Id<OperationRow>(bound)).operation;
        if (!is<Bound>(check) || check.acknowledged || !check.comparison.same(below)) {
            return false;
        }
        const position = check.index;
        if (!is<Id<Place>>(position)) {
            return false;
        }
        const path = code.body.place(position);
        const root = path.root;
        if (path.steps.count !== 0 || !is<Id<Slot>>(root) || !root.same(index)) {
            return false;
        }
        const slot = code.body.slot(index);
        if (is<InputSlot>(slot.role)) {
            return this.fillers.original(index);
        }
        const source = this.fillers.source(index);
        return isTemporary(slot) && source !== null && !this.nested(source);
    }

    private plainRoot(code: Verified, id: PlaceId, saved: boolean, fixedRead: boolean): Id<Slot> | null {
        const path = code.body.place(id);
        const root = path.root;
        if (!is<Id<Slot>>(root)) {
            return null;
        }
        const slot = code.body.slot(root);
        const input = is<InputSlot>(slot.role);
        if (!input && !isLocal(slot)) {
            return null;
        }
        let first: uint32 = 0;
        if (!slot.content.owned()) {
            if (input ? !this.fillers.original(root) : this.fillers.lent(root) === null) {
                return null;
            }
            if (path.steps.count === 0 || !is<TargetStep>(code.body.step(code.body.at(path.steps, 0)))) {
                return null;
            }
            first = 1;
        }
        for (let i = first; i < path.steps.count; i += 1) {
            const step = code.body.step(code.body.at(path.steps, i));
            if (is<FieldStep>(step)) {
                continue;
            }
            if (!saved || i + 1 !== path.steps.count || !is<ElementStep>(step)) {
                return null;
            }
            if (fixedRead && !is<Id<Slot>>(step.index) && step.bound === null) {
                continue;
            }
            if (!this.savedIndex(code, step)) {
                return null;
            }
        }
        return root;
    }

    presenceOnly(position: uint32): boolean {
        return this.presence.at(position) !== 0;
    }

    measured(position: uint32): boolean {
        return this.slots.measured.at(position) !== 0;
    }

    whole(position: uint32): boolean {
        return this.slots.whole.at(position) !== 0;
    }
    original(position: uint32): boolean {
        return this.slots.loans.at(position) !== 0;
    }

    // A reservation may wait through other operands. Only take a mutable
    // reference here for a direct transfer into a single-source local.
    private delivered(slot: Id<Slot>, loan: Borrow): boolean {
        const id = this.fillers.source(loan.result);
        const write = this.fillers.source(slot);
        if (id === null || write === null) {
            return false;
        }
        const from = this.stays.outline.spot(id);
        const to = this.stays.outline.spot(write);
        return from.block === to.block && from.position + 1 === to.position;
    }

    references(program: Program, code: Verified, signature: CallSignature, manual: Uint32Vector): Uint32Vector {
        let references = zeros(code.body.slotCount());
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            if (manual.at(i) !== 0) {
                continue;
            }
            const slot = new Id<Slot>(i);
            const target = code.body.slot(slot);
            const origin = this.slots.loans.at(i);
            if (target.content.owned() && origin === 0) {
                continue;
            }
            if (!isLocal(target) && !isTemporary(target)) {
                continue;
            }
            const loan = this.fillers.lent(slot);
            const id = origin !== 0 ? new Id<Place>(origin - 1) : loan === null ? null : loan.place;
            if (id === null) {
                continue;
            }
            const root = this.plainRoot(
                code,
                id,
                loan !== null && isLocal(target),
                loan !== null && loan.access.read(),
            );
            if (root === null || manual.at(root.position) !== 0) {
                continue;
            }
            const parent = code.body.slot(root);
            const role = parent.role;
            if (is<InputSlot>(role) && lendsInput(program, signature, role.position)) {
                continue;
            }
            if (!parent.content.owned() && !is<InputSlot>(role)) {
                continue;
            }
            if (loan === null) {
                references.replace(i, 1);
            } else {
                if (manual.at(loan.result.position) !== 0) {
                    continue;
                }
                if (loan.access.mutable() && (!isLocal(target) || !this.delivered(slot, loan))) {
                    continue;
                }
                markChain(code, this.fillers, loan.result, slot, references);
            }
        }
        // A nested leaf can be aligned even when its containing field is not.
        // Preserve the checked address until the use that needs a reference.
        for (let i: uint32 = 0; i < program.addressCount(this.body); i += 1) {
            const demand = program.address(this.body, i);
            const op = code.body.row(demand.operation).operation;
            if (is<Borrow>(op) && op.place.position === demand.place.position) {
                references.replace(op.result.position, 0);
            }
        }
        return move(references);
    }
}
