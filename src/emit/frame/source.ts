import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { TypeId } from "@types/rows/type-rows";
import type { BodyRows } from "@core/bodies/body";
import { Advance } from "@core/operations/control";
import { wholeSlot } from "@core/bodies/fillers";
import { ClosureBuild } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Copy, Pin, Write } from "@core/operations/transfer";
import type { Operation, OperationId } from "@core/operations/operation";
import { type Place, type PlaceId, selector } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { type Nesting, nesting } from "@program/reads/nesting";
import type { Program } from "@program/rows/program";
import type { BodyForm } from "@core/bodies/function";
import { builtFirst, builtFollowing } from "@types/builtins/operations";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { temporary } from "../../layout/loans/place.js";
import { rootType, throughSlice } from "../../layout/model/place.js";
import { replaceable } from "../../layout/model/shape.js";
import { FaultSite } from "./frame.js";
import { Releases } from "@program/targets/releases";

// The body that is translated, with the answers about it. Nothing here changes.
export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly code: borrow<Verified, code>;
    readonly body: uint32;
    readonly form: BodyForm;
    readonly releases: Releases;
    private readonly nesting: Nesting;
    // Temporaries with a loan that a closure takes, and loans that only name a place.
    private captured: Uint32Vector;
    // Results of a `Pin`. They hold nothing.
    private pins: Uint32Vector;
    // Entries of a loop over a map or a set.
    private cursors: Uint32Vector;
    private iterators: Uint32Vector;
    // Temporaries in the places of both.
    private kept: Uint32Vector;

    constructor(program: Program, layout: Layout, code: Verified, body: uint32, form: BodyForm) {
        this.program = program;
        this.layout = layout;
        this.code = code;
        this.body = body;
        this.form = form;
        this.releases = new Releases(code, layout.releasing, zeros(code.facts.releases.count()));
        this.nesting = nesting(code);
        this.captured = zeros(code.body.rows.slots.count());
        this.kept = zeros(code.body.rows.slots.count());
        this.pins = zeros(code.body.rows.slots.count());
        this.iterators = zeros(form.waits ? code.body.rows.slots.count() : 0);
        this.cursors = zeros(code.body.rows.slots.count());
        for (let position: uint32 = 0; position < code.body.rows.slots.count(); position += 1) {
            const named = this.named(new Id<Slot>(position));
            if (named !== null) this.keep(code.body.rows, named);
        }
        for (let position: uint32 = 0; position < code.body.rows.places.count(); position += 1) this.slices(code.body.rows, new Id<Place>(position));
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.rows.operations.at(id).operation;
            if (is<ClosureBuild>(operation)) this.captures(code.body.rows, operation);
            else if (is<Advance>(operation) && operation.waits) this.iterators.replace(operation.sequence.position, 1);
            else if (is<Pin>(operation)) this.pins.replace(operation.result.position, 1);
            else this.walks(code.body.rows, operation);
        }
    }

    // Only the dedicated loop slot is closed by JavaScript itself.
    iterator(place: PlaceId): boolean {
        if (!this.form.waits) return false;
        const slot = wholeSlot(this.code.body.rows, place);
        return slot !== null && this.iterators.at(slot.position) !== 0;
    }

    // The entry of a loop goes from the call that gives it into the slot of the loop, and from there into temporaries.
    private walks(this: mut<Source>, rows: BodyRows, operation: Operation): void {
        if (is<Call>(operation)) {
            const target = operation.target;
            const result = operation.result;
            if (result === null || !is<BuiltInTarget>(target)) return;
            if (target.operation.same(builtFirst) || target.operation.same(builtFollowing)) this.cursors.replace(result.position, 1);
        } else if (is<Copy>(operation)) {
            const from = rows.places.at(operation.place);
            const root = from.root;
            if (from.steps.count === 0 && is<Id<Slot>>(root) && this.cursor(root)) this.cursors.replace(operation.result.position, 1);
        } else if (is<Write>(operation)) {
            const to = rows.places.at(operation.place).root;
            const value = operation.value;
            if (is<Id<Slot>>(value) && is<Id<Slot>>(to) && this.cursor(value)) this.cursors.replace(to.position, 1);
        }
    }

    private captures(this: mut<Source>, rows: BodyRows, build: ClosureBuild): void {
        for (let position: uint32 = 0; position < build.captures.count; position += 1) {
            const capture = rows.captures.at(rows.pool.at(build.captures, position));
            const value = capture.value;
            if (!temporary(rows, value) || rows.slots.at(value).content.owned()) continue;
            this.captured.replace(value.position, 1);
            this.keep(rows, capture.source);
        }
    }

    // The expression of an element of a slice uses the slice twice.
    private slices(this: mut<Source>, rows: BodyRows, id: PlaceId): void {
        const place = rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root) || !temporary(rows, root)) return;
        if (throughSlice(rows, this.layout.shapes, place, rows.slots.at(root).type)) this.kept.replace(root.position, 1);
    }

    // The place is used more than once, so the temporaries in it need variables.
    private keep(this: mut<Source>, rows: BodyRows, id: PlaceId): void {
        const place = rows.places.at(id);
        const root = place.root;
        if (is<Id<Slot>>(root) && temporary(rows, root)) this.kept.replace(root.position, 1);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const index = selector(rows.steps.at(rows.pool.at(place.steps, position)));
            if (index !== null) this.kept.replace(index.position, 1);
        }
    }

    slot(id: SlotId): Slot { return this.code.body.rows.slots.at(id); }
    name(id: SlotId): string | null {
        const name = this.slot(id).name;
        return name === null ? null : name.text;
    }
    place(id: PlaceId): Place { return this.code.body.rows.places.at(id); }

    // Whether the value of a temporary is written where it is used.
    nested(id: SlotId): boolean {
        return this.nesting.nests(id) && !this.pin(id) && this.named(id) === null && this.captured.at(id.position) === 0 && this.kept.at(id.position) === 0;
    }

    // Whether nobody uses what the operation computes. The output has nothing for it.
    spared(id: OperationId): boolean { return this.nesting.spares(id); }

    // Whether a closure takes the loan in the temporary. Then it uses the place itself, and there is no variable.
    lent(id: SlotId): boolean { return this.captured.at(id.position) !== 0; }
    // The place that a loan only names, or null. Such a loan has no variable either.
    named(id: SlotId): PlaceId | null { return this.layout.loans.named(this.body, id); }
    // Whether the slot only says that a place is held. The output has nothing for it.
    pin(id: SlotId): boolean { return this.pins.at(id.position) !== 0; }
    // Whether the slot holds the entry of a loop, which moves on, and not one that was searched.
    cursor(id: SlotId): boolean { return this.cursors.at(id.position) !== 0; }
    boxed(id: SlotId): boolean { return this.layout.loans.boxed(this.body, id); }

    // The node of a slot that holds a loan for change.
    node(id: SlotId): uint32 { return this.layout.loans.slot(this.body, id); }

    // Whether the slot holds a base, and its key is somewhere else.
    addressed(id: SlotId): boolean {
        const slot = this.slot(id);
        return replaceable(this.program.types, slot.type, slot.content.mutable()) && this.layout.loans.addressed(this.node(id));
    }

    // Whether the key is a value of its own beside the base.
    keyed(id: SlotId): boolean { return this.addressed(id) && this.layout.loans.key(this.node(id)) === null; }

    // The same for the result of the body.
    returnsKey(): boolean {
        const result = this.code.body.result;
        if (result === null || !replaceable(this.program.types, result.type, result.content.mutable())) return false;
        const node = this.layout.loans.result(this.program, this.layout.bodies, this.body);
        return this.layout.loans.addressed(node) && this.layout.loans.key(node) === null;
    }

    rootType(place: Place): TypeId { return rootType(this.program, this.code.body.rows, place); }
}

// What a failure of the operation names.
export function faultSite(source: Source, id: OperationId, operation: string): FaultSite {
    const site = source.program.site(source.code.body.rows.operations.at(id).origin);
    return new FaultSite(operation, site.start, site.end);
}
