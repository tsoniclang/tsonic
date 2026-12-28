import { guard, type LoopGuard } from "@program/reads/guard";
import { Addresses } from "../../layout/loans/addresses.js";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { TypeId } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import { Edge, wayFailed } from "@core/bodies/edge";
import { Possible, type Release } from "@core/bodies/release";
import { Advance, Produce } from "@core/operations/control";
import { filled, wholeSlot } from "@core/bodies/fillers";
import { ClosureBuild } from "@core/operations/build";
import { Call, BuiltInTarget } from "@core/operations/call";
import { opAdd, opMultiply, opSubtract } from "@syntax/tokens/operators";
import { modeWrapping } from "@types/domains/operators";
import { Arithmetic, Test } from "@core/operations/compute";
import { type BuiltIn, builtEnd, builtFind, builtFindLast, builtSlice, builtStart } from "@types/builtins/operations";
import { formNull, wide } from "../../layout/model/shape.js";
import { Borrow, Pin } from "@core/operations/transfer";
import type { OperationId } from "@core/operations/operation";
import { type Place, type PlaceId, selector, TargetStep } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { chain } from "@program/reads/chain";
import { type Nesting, nesting, ordered, type Original, Site } from "@program/reads/nesting";
import type { Program } from "@program/rows/program";
import type { BodyForm } from "@core/bodies/function";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { temporary } from "../../layout/loans/place.js";
import { rootType, throughSlice } from "../../layout/model/place.js";
import { replaceable } from "../../layout/model/shape.js";
import { FaultSite } from "./frame.js";
import { inputSlot } from "../../layout/model/input.js";

// A nested bigint result can wait for its enclosing sum to reduce it.
function reducesLater(code: Verified, consumer: OperationId, producer: OperationId): boolean {
    const outer = code.body.row(consumer).operation;
    if (!is<Arithmetic>(outer) || !wide(outer.domain) || !outer.policy.same(modeWrapping)) return false;
    if (!outer.operator.same(opAdd) && !outer.operator.same(opSubtract)) return false;
    const inner = code.body.row(producer).operation;
    if (!is<Arithmetic>(inner) || !outer.domain.same(inner.domain) || !inner.policy.same(modeWrapping)) return false;
    return inner.operator.same(opAdd) || inner.operator.same(opSubtract) || inner.operator.same(opMultiply);
}

// A for-await body starts too late to choose a cleanup on a rejected
// request. Expand that request when it has work outside the iterator.
function explicitRequest(code: Verified, operation: OperationId): boolean {
    const starts = code.starts(operation);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = code.at(starts, i);
        const site = code.start(id).site;
        if (!is<Edge>(site) || !site.way.same(wayFailed)) continue;
        const answer = code.answer(id);
        if (is<Possible>(answer) && code.route(answer.route).first !== null) return true;
    }
    return false;
}

export class Source {
    // Use the checked supplier, never the spelling or the callable signature.
    ends(type: TypeId, place: PlaceId | SlotId): boolean {
        if (!this.layout.releasing.has(type) || this.layout.classes.delivery(type) !== null) return false;
        const supplier = this.code.end(place);
        if (supplier === null) return true;
        const id = supplier.closure;
        if (id === null) return false;
        const body: borrow<Body> = this.program.closure(id).code.body;
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            const slot = body.slot(body.at(body.captures, i));
            if (slot.content.owned() && this.layout.releasing.has(slot.type)) return true;
        }
        return false;
    }

    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly code: borrow<Verified, code>;
    readonly body: uint32;
    readonly form: BodyForm;
    private textUses: Uint32Vector;
    private inline: Uint32Vector;
    private originals: Uint32Vector;
    private readonly nesting: Nesting;

    caseCount(choice: OperationId): uint32 {
        const selection = chain(this.program, this.code, this.nesting, choice);
        return selection === null ? 0 : selection.count();
    }

    // Temporaries with a loan that a closure takes, and loans that only name a place.
    private captured: Uint32Vector;
    // Results of a `Pin`. They hold nothing.
    private pins: Uint32Vector;
    private iterators: Uint32Vector;
    // Temporaries in the places of both.
    private readonly addresses: Addresses;
    private kept: Uint32Vector;

    constructor(program: Program, layout: Layout, code: Verified, body: uint32, form: BodyForm) {
        this.addresses = new Addresses(program.types, code, layout.shapes, layout.inputs, body);
        this.program = program;
        this.layout = layout;
        this.code = code;
        this.body = body;
        this.form = form;
        this.nesting = nesting(code, ordered);
        this.captured = zeros(code.body.slotCount());
        this.kept = zeros(code.body.slotCount());
        this.pins = zeros(code.body.slotCount());
        this.iterators = new Uint32Vector(code.body.slotCount());
        this.textUses = zeros(code.body.operationCount());
        this.inline = zeros(code.body.slotCount());
        this.originals = zeros(code.body.operationCount());
        for (let position: uint32 = 0; position < code.body.slotCount(); position += 1) {
            const named = this.named(new Id<Slot>(position));
            if (named !== null) this.keep(code.body, named);
        }
        for (let position: uint32 = 0; position < code.body.placeCount(); position += 1) this.slices(code.body, new Id<Place>(position));
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (is<ClosureBuild>(operation)) this.captures(code.body, operation);
            else if (is<Advance>(operation) && is<Produce>(operation.item)) {
                const slot = operation.source;
                const expanded = explicitRequest(code, id);
                let mode: uint32 = 0;
                if (operation.item.waits) mode = expanded ? 2 : 3;
                else if (!expanded && !layout.outside.gives(code.body.slot(slot).type)) mode = 1;
                this.iterators.extend(slot.position + 1);
                this.iterators.replace(slot.position, mode);
            }
            else if (is<Pin>(operation)) this.pins.replace(operation.result.position, 1);
            if (is<Test>(operation) && operation.arms.count === 1 && layout.shapes.form(code.body.at(operation.arms, 0)).same(formNull)) {
                const find = this.textCall(id, 0, builtFind, builtFindLast);
                if (find !== null) {
                    this.textUses.replace(find.position, 1);
                    this.textUses.replace(id.position, 1);
                }
            }
            if (is<Call>(operation)) {
                const target = operation.target;
                if (is<BuiltInTarget>(target) && target.operation.same(builtSlice)) this.wholeText(id, operation);
            }
            const uses = code.uses(id);
            for (let j: uint32 = 0; j < uses.count; j += 1) {
                const use = code.use(code.at(uses, j));
                const at = this.nesting.at(new Site(id, use.order));
                if (at === null) continue;
                const source = at.original;
                if (source !== null && this.unclaimed(source)) this.originals.replace(source.copy.position, source.place.position + 1);
                if (!at.here) continue;
                const slot = inputSlot(code, use);
                if (slot !== null) this.inline.replace(slot.position, is<Arithmetic>(operation) && reducesLater(code, id, at.producer) ? 2 : 1);
            }
        }
        // Synchronous IteratorClose cannot replace a body failure by a later close failure.
        if (this.iterators.count() !== 0) {
            for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
                const slot = wholeSlot(code.body, code.release(new Id<Release>(i)).place);
                if (slot !== null && slot.position < this.iterators.count() && this.iterators.at(slot.position) === 1) {
                    this.iterators.replace(slot.position, 0);
                }
            }
        }
    }

    // Read only an operand which shared placed inside this use.
    producer(id: OperationId, input: uint32): OperationId | null {
        const uses = this.code.uses(id);
        if (input >= uses.count) return null;
        const use = this.code.use(this.code.at(uses, input));
        const at = this.nesting.at(new Site(id, use.order));
        return at === null || !at.here ? null : at.producer;
    }

    private textCall(id: OperationId, input: uint32, first: BuiltIn, other: BuiltIn): OperationId | null {
        const read = this.producer(id, input);
        if (read === null) return null;
        const loan = this.code.body.row(read).operation;
        if (!is<Borrow>(loan) || wholeSlot(this.code.body, loan.place) === null) return null;
        const result = this.producer(read, 0);
        if (result === null) return null;
        const call = this.code.body.row(result).operation;
        if (!is<Call>(call)) return null;
        const target = call.target;
        if (!is<BuiltInTarget>(target)) return null;
        return target.operation.same(first) || target.operation.same(other) ? result : null;
    }

    private textRoot(id: OperationId): SlotId | null {
        const read = this.producer(id, 0);
        if (read === null) return null;
        const loan = this.code.body.row(read).operation;
        if (!is<Borrow>(loan)) return null;
        const place = this.place(loan.place);
        const root = place.root;
        if (!is<Id<Slot>>(root) || this.slot(root).content.mutable()) return null;
        if (place.steps.count === 0) return root;
        if (place.steps.count !== 1 || !is<TargetStep>(this.code.body.step(this.code.body.at(place.steps, 0)))) return null;
        return root;
    }

    private wholeText(this: mut<Source>, id: OperationId, slice: Call): void {
        if (slice.inputs.count !== 3) return;
        const from = this.textCall(id, 1, builtStart, builtStart);
        const to = this.textCall(id, 2, builtEnd, builtEnd);
        if (from === null || to === null) return;
        const value = this.textRoot(id);
        const left = this.textRoot(from);
        const right = this.textRoot(to);
        if (value === null || left === null || right === null || !value.same(left) || !value.same(right)) return;
        this.textUses.replace(from.position, 2);
        this.textUses.replace(to.position, 2);
        this.textUses.replace(id.position, 2);
    }

    presence(id: OperationId): boolean { return this.textUses.at(id.position) === 1; }
    entire(id: OperationId): boolean { return this.textUses.at(id.position) === 2; }

    // The original read can omit the storage copy even when it must
    // keep its name. Leave every forwarding step and conversion in place.
    // A physical JS claim still needs its matching release.
    private unclaimed(original: Original): boolean {
        if (this.layout.releasing.has(this.place(original.place).type)) return false;
        for (let i: uint32 = 0; i < original.via.count; i += 1) {
            const id = this.nesting.via(original.via, i);
            const result = filled(this.code.body, this.code.body.row(id).operation);
            if (result === null || this.layout.releasing.has(this.slot(result).type)) return false;
        }
        return true;
    }

    original(copy: OperationId): PlaceId | null {
        const at = this.originals.at(copy.position);
        return at === 0 ? null : new Id<Place>(at - 1);
    }

    header(id: OperationId): LoopGuard | null { return guard(this.code, this.nesting, id); }

    implicit(slot: SlotId): boolean {
        if (slot.position >= this.iterators.count()) return false;
        const mode = this.iterators.at(slot.position);
        return mode === 1 || mode === 3;
    }

    expanded(place: PlaceId): boolean {
        if (!this.form.waits) return false;
        const slot = wholeSlot(this.code.body, place);
        return slot !== null && slot.position < this.iterators.count() && this.iterators.at(slot.position) === 2;
    }

    // Only the dedicated loop slot is closed by JavaScript itself.
    iterator(place: PlaceId): boolean {
        if (!this.form.waits) return false;
        const slot = wholeSlot(this.code.body, place);
        return slot !== null && this.implicit(slot);
    }


    private captures(this: mut<Source>, rows: Body, build: ClosureBuild): void {
        for (let position: uint32 = 0; position < build.captures.count; position += 1) {
            const capture = rows.capture(rows.at(build.captures, position));
            const value = capture.value;
            if (!temporary(rows, value) || rows.slot(value).content.owned()) continue;
            this.captured.replace(value.position, 1);
            this.keep(rows, capture.source);
        }
    }

    // The expression of an element of a slice uses the slice twice.
    private slices(this: mut<Source>, rows: Body, id: PlaceId): void {
        const place = rows.place(id);
        const root = place.root;
        if (!is<Id<Slot>>(root) || !temporary(rows, root)) return;
        if (throughSlice(rows, this.layout.shapes, place, rows.slot(root).type)) this.kept.replace(root.position, 1);
    }

    // The place is used more than once, so the temporaries in it need variables.
    private keep(this: mut<Source>, rows: Body, id: PlaceId): void {
        const place = rows.place(id);
        const root = place.root;
        if (is<Id<Slot>>(root) && temporary(rows, root)) this.kept.replace(root.position, 1);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const index = selector(rows.step(rows.at(place.steps, position)));
            if (index !== null) this.kept.replace(index.position, 1);
        }
    }

    slot(id: SlotId): Slot { return this.code.body.slot(id); }
    name(id: SlotId): string | null {
        const name = this.slot(id).name;
        return name === null ? null : name.text;
    }
    place(id: PlaceId): Place { return this.code.body.place(id); }

    // Whether the value of a temporary is written where it is used.
    nested(id: SlotId): boolean {
        return this.inline.at(id.position) !== 0 && !this.pin(id) && this.named(id) === null && this.captured.at(id.position) === 0 && this.kept.at(id.position) === 0;
    }

    reducedBySum(id: SlotId): boolean { return this.inline.at(id.position) === 2 && this.nested(id); }

    // Whether nobody uses what the operation computes. The output has nothing for it.
    spared(id: OperationId): boolean { return this.nesting.spares(id); }

    // Whether a closure takes the loan in the temporary. Then it uses the place itself, and there is no variable.
    lent(id: SlotId): boolean { return this.captured.at(id.position) !== 0; }
    // The place that a loan only names, or null. Such a loan has no variable either.
    named(id: SlotId): PlaceId | null { return this.addresses.names.at(id); }
    // Whether the slot only says that a place is held. The output has nothing for it.
    pin(id: SlotId): boolean { return this.pins.at(id.position) !== 0; }
    boxed(id: SlotId): boolean { return this.addresses.boxed(id); }

    // A named local path is already the referent. Other change slots hold a base and key.
    addressed(id: SlotId): boolean {
        const slot = this.slot(id);
        return this.named(id) === null && replaceable(this.program.types, slot.type, slot.content.local()) && !this.layout.inputs.direct(this.body, id);
    }

    returnsKey(): boolean {
        const result = this.code.body.result;
        return result !== null && replaceable(this.program.types, result.type, result.content.local());
    }

    rootType(place: Place): TypeId { return rootType(this.program, this.code.body, place); }
}

// What a failure of the operation names.
export function faultSite(source: Source, id: OperationId, operation: string): FaultSite {
    const site = source.program.site(source.code.body.row(id).origin);
    return new FaultSite(operation, site.start, site.end);
}
