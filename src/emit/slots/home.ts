import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { Possible, Suspend, type SupportId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { partSlots, resultOf, returnedTo } from "@core/bodies/inputs";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Parts } from "@core/operations/parts";
import type { PlaceId } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import { Protect } from "@core/operations/control";
import { Move, Write } from "@core/operations/transfer";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { Mentions } from "./mention.js";
import type { Points } from "./point.js";
import type { Levels } from "./level.js";
import type { Source } from "../frame/source.js";
import type { Spaces } from "./space.js";
import type { Variables } from "./variable.js";

// What is known about a body when the homes of its slots are chosen.
class Known {
    readonly source: borrow<Source, source>;
    readonly outline: borrow<Outline, outline>;
    readonly levels: borrow<Levels, levels>;
    readonly variables: borrow<Variables, variables>;

    constructor(source: Source, outline: Outline, levels: Levels, variables: Variables) {
        this.source = source;
        this.outline = outline;
        this.levels = levels;
        this.variables = variables;
    }
}

// What stores each slot that has a variable: the variable itself, a `Space`, a `Keep`, and one of these as a field of the frame.
export class Homes {
    // One for a slot in a `Space`, two for one in a `Keep`.
    private stores: Uint32Vector;
    private fields: Uint32Vector;
    private locals: Uint32Vector;

    constructor(source: Source, outline: Outline, levels: Levels, variables: Variables, points: Points) {
        const known = new Known(source, outline, levels, variables);
        const count = source.code.body.slotCount();
        this.stores = zeros(count);
        this.fields = zeros(count);
        this.locals = zeros(0);
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            this.guarded(known, id, points);
            if (source.suspends()) this.suspended(source, id);
        }
        const inputs = source.code.body.inputs;
        for (let position: uint32 = 0; source.suspends() && position < inputs.count; position += 1) {
            this.fields.replace(source.code.body.at<Slot>(inputs, position).position, 1);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!variables.lasting(source, new Id<Slot>(position))) this.fields.replace(position, 0);
            if (this.fields.at(position) !== 0 || variables.outlasts(new Id<Slot>(position))) this.stores.replace(position, 2);
        }
    }

    // A variable can be needed in another entry group of this step without being
    // live at a suspension. Only its native declaration changes scope.
    groups(this: mut<Homes>, source: Source, levels: Levels, variables: Variables, points: Points): void {
        if (points.count === 0) return;
        this.locals = zeros(this.fields.count());
        const uses: borrow<Mentions> = variables.mentions;
        for (let index: uint32 = 0; index < uses.count(); index += 1) {
            const slot = uses.slot(index);
            if (this.field(slot) || this.local(slot)) continue;
            const home = variables.home(slot);
            const at = uses.spot(index);
            const use = levels.project(at, home.block);
            if (!points.separates(source.code.body, levels, home, use.position, at.block !== home.block || uses.behind(index))) continue;
            this.locals.replace(slot.position, 1);
            this.stores.replace(slot.position, 2);
        }
    }

    local(slot: SlotId): boolean { return this.locals.count() !== 0 && this.locals.at(slot.position) !== 0; }

    // The slots of which the plan knows whether they are full.
    join(this: mut<Homes>, spaces: Spaces): void {
        for (let position: uint32 = 0; position < this.stores.count(); position += 1) if (spaces.has(new Id<Slot>(position))) this.stores.replace(position, 1);
    }

    // In a frame, or in a variable that Mojo does not follow.
    stored(slot: SlotId): boolean { return this.stores.at(slot.position) !== 0; }
    // In a storage that knows whether something is in it.
    keeps(slot: SlotId): boolean { return this.stores.at(slot.position) === 2; }
    field(slot: SlotId): boolean { return this.fields.at(slot.position) !== 0; }

    // A slot outside of a `try` with a finalizer that gets a value or gives it away inside. Behind the finalizer Mojo does not know
    // which way was taken.
    private guarded(this: mut<Homes>, known: Known, id: OperationId, points: Points): void {
        const rows: borrow<Body> = known.source.code.body;
        const operation = rows.row(id).operation;
        // With a waiting handler the catch argument is outside the native
        // except even when its last use is before the first suspension.
        if (points.count !== 0 && is<Protect>(operation)) {
            const handler = operation.handler;
            if (handler !== null && known.variables.read(handler.error) && points.inside(rows, handler.body).any()) {
                this.stores.replace(handler.error.position, 2);
            }
        }
        const result = resultOf(operation);
        if (result !== null) this.loose(known, id, result);
        const back = returnedTo(operation);
        if (back !== null) this.loose(known, id, back);
        if (is<Write>(operation)) this.root(known, id, operation.place);
        if (is<Move>(operation)) this.root(known, id, operation.place);
        if (!is<Parts>(operation)) return;
        const parts: IdList<Slot> = partSlots(rows, operation);
        for (let part: uint32 = 0; part < parts.count(); part += 1) this.loose(known, id, parts.at(part));
    }

    private root(this: mut<Homes>, known: Known, id: OperationId, place: PlaceId): void {
        const root = known.source.place(place).root;
        if (is<Id<Slot>>(root)) this.loose(known, id, root);
    }

    private loose(this: mut<Homes>, known: Known, id: OperationId, slot: SlotId): void {
        const spot = known.variables.at(slot);
        if (spot === null || this.stores.at(slot.position) !== 0) return;
        const first = known.levels.at(spot);
        let block = known.outline.spot(id).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(known.outline.owner(block) - 1);
            const guarded = known.source.guards(owner) && !known.outline.last(block);
            if (guarded && !known.outline.within(block, first)) return this.stores.replace(slot.position, 2);
            block = known.outline.spot(owner).block;
        }
    }

    // Each saved pointer and every live parent must still point into the same storage when the frame resumes.
    private pin(this: mut<Homes>, source: Source, place: PlaceId): void {
        const root = source.place(place).root;
        if (is<Id<Slot>>(root)) this.fields.replace(root.position, 1);
    }

    private preserve(this: mut<Homes>, source: Source, first: SupportId): void {
        let id: SupportId | null = first;
        while (id !== null) {
            const support = source.code.support(id);
            this.pin(source, support.backing);
            id = support.needsParent ? support.parent : null;
        }
    }

    // Take the union of storage requirements across actual suspensions. Ready and outstanding use the frame header.
    private suspended(this: mut<Homes>, source: Source, id: OperationId): void {
        const code: borrow<Verified> = source.code;
        const starts = code.starts(id);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const start = code.at(starts, i);
            if (!is<Suspend>(code.start(start).site) || !is<Possible>(code.answer(start))) continue;
            const live = code.frame(start).live;
            for (let j: uint32 = 0; j < live.count; j += 1) {
                const row = code.livePlace(code.at(live, j));
                this.pin(source, row.place);
                for (let k: uint32 = 0; k < row.indices.count; k += 1) this.fields.replace(code.at(row.indices, k).position, 1);
                for (let k: uint32 = 0; k < row.supports.count; k += 1) this.preserve(source, code.at(row.supports, k));
            }
        }
    }
}
