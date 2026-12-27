import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { BodyRows } from "@core/bodies/body";
import { Protect } from "@core/operations/control";
import { partSlots, resultOf, returnedTo } from "@core/bodies/inputs";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Parts } from "@core/operations/parts";
import type { PlaceId } from "@core/storage/place";
import type { LivePlace } from "@core/bodies/release";
import type { Slot, SlotId } from "@core/storage/slot";
import { Move, Write } from "@core/operations/transfer";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { Levels } from "./level.js";
import type { Points } from "./point.js";
import type { Source } from "../frame/source.js";
import type { Spaces } from "./space.js";
import type { Variables } from "./variable.js";

// What is known about a body when the homes of its slots are chosen.
class Known {
    readonly source: borrow<Source, source>;
    readonly outline: borrow<Outline, outline>;
    readonly levels: borrow<Levels, levels>;
    readonly points: borrow<Points, points>;
    readonly variables: borrow<Variables, variables>;

    constructor(source: Source, outline: Outline, levels: Levels, points: Points, variables: Variables) {
        this.source = source;
        this.outline = outline;
        this.levels = levels;
        this.points = points;
        this.variables = variables;
    }
}

// What stores each slot that has a variable: the variable itself, a `Space`, a `Keep`, and one of these as a field of the frame.
export class Homes {
    // One for a slot in a `Space`, two for one in a `Keep`.
    private stores: Uint32Vector;
    private fields: Uint32Vector;

    constructor(source: Source, outline: Outline, levels: Levels, points: Points, variables: Variables) {
        const known = new Known(source, outline, levels, points, variables);
        const count = source.code.body.rows.slots.count();
        this.stores = zeros(count);
        this.fields = zeros(count);
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            this.moved(known, id);
            if (points.count !== 0) this.suspended(known, id);
        }
        if (points.count !== 0) this.across(known);
        const inputs = source.code.body.inputs;
        for (let position: uint32 = 0; source.suspends() && position < inputs.count; position += 1) {
            this.fields.replace(source.code.body.rows.pool.at<Slot>(inputs, position).position, 1);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!variables.lasting(source, new Id<Slot>(position))) this.fields.replace(position, 0);
            if (this.fields.at(position) !== 0 || variables.outlasts(new Id<Slot>(position))) this.stores.replace(position, 2);
        }
    }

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
    private moved(this: mut<Homes>, known: Known, id: OperationId): void {
        const rows: borrow<BodyRows> = known.source.code.body.rows;
        const operation = rows.operations.at(id).operation;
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

    // What the shared compiler names, and the error of a handler that stands behind its `try`.
    private suspended(this: mut<Homes>, known: Known, id: OperationId): void {
        const live = known.source.code.facts.operations.at(id).live;
        for (let position: uint32 = 0; position < live.count; position += 1) {
            const row = known.source.code.facts.live.at(known.source.code.facts.pool.at<LivePlace>(live, position));
            const root = known.source.place(row.place).root;
            if (is<Id<Slot>>(root)) this.fields.replace(root.position, 1);
        }
        const operation = known.source.code.body.rows.operations.at(id).operation;
        const handler = is<Protect>(operation) ? operation.handler : null;
        if (handler !== null && known.points.inside(known.source.code.body, handler.body).any()) this.fields.replace(handler.error.position, 1);
    }

    // The slots that are used on both sides of a point. An operation with a point inside is on both sides of it.
    private across(this: mut<Homes>, known: Known): void {
        let firsts = zeros(this.fields.count());
        let lasts = zeros(this.fields.count());
        for (let row: uint32 = 0; row < known.variables.mentions.count(); row += 1) {
            const slot = known.variables.mentions.slot(row);
            const home = known.variables.home(slot);
            const spot = known.variables.mentions.spot(row);
            const at = known.levels.project(spot, home.block);
            const inner = at.position !== spot.position;
            const point = known.points.within(known.levels.at(at)).any();
            const start = at.position * 2;
            const first = point && !inner && known.variables.mentions.behind(row) ? start + 1 : start;
            const last = point && inner ? start + 1 : first;
            if (firsts.at(slot.position) === 0 || first + 1 < firsts.at(slot.position)) firsts.replace(slot.position, first + 1);
            if (last + 1 > lasts.at(slot.position)) lasts.replace(slot.position, last + 1);
        }
        for (let position: uint32 = 0; position < firsts.count(); position += 1) {
            if (firsts.at(position) === 0) continue;
            const first = firsts.at(position) - 1;
            const start = (first - first % 2) / 2;
            const id = known.levels.ordered(start);
            // The first point at or behind the first use.
            const here = first % 2 === 0 && known.points.within(id).any();
            const next = here ? start + 1 : known.points.next(id);
            if (next !== 0 && lasts.at(position) - 1 >= (next - 1) * 2 + 1) this.fields.replace(position, 1);
        }
    }
}
