import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Slot } from "../core/slot.js";
import type { Block } from "../core/block.js";
import type { Taken } from "../core/place.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import { type PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import { Present, Transfer, Choice, type ExpressionId } from "../typing/expressions.js";
import { Snapshot } from "./arrays.js";
import { takePresent } from "./coalesce.js";
import { named, Segment } from "./places.js";
import { deliver, explicit, read } from "./transfers.js";
import { Fork } from "./conditions.js";
import type { Frame } from "./frame.js";
import { widen } from "./unions.js";

export class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly mode: PassingMode | null;

    constructor(id: ExpressionId, mode: PassingMode | null) {
        this.id = id;
        this.mode = mode;
    }
}

export class Finish implements ImplicitlyCopyable {
    readonly visit: Visit;

    constructor(visit: Visit) { this.visit = visit; }
}

export class Arm implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly fork: Fork;
    readonly yes: Block | null;
    readonly selection: Selection | null;

    constructor(visit: Visit, fork: Fork, yes: Block | null, selection: Selection | null) {
        this.selection = selection;
        this.visit = visit;
        this.fork = fork;
        this.yes = yes;
    }
}

export class Project implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly path: Segment;
    readonly transfer: Transfer | null;

    constructor(visit: Visit, path: Segment, transfer: Transfer | null) {
        this.visit = visit;
        this.path = path;
        this.transfer = transfer;
    }

    finish(frame: mut<Frame>, rows: TypedRows, root: Taken | null, segments: Arena<Segment>): Taken | null {
        if (!is<Id<Slot>>(root)) return root;
        const place = this.path.place(frame, rows, root, segments);
        const row = rows.expressions.at(this.path.leaf);
        const node = row.node;
        const stored = frame.builder.rows.places.at(place).type;
        const transfer = this.transfer;
        if (transfer !== null) {
            const call = rows.expressions.at(this.visit.id).node;
            const result = explicit(frame, call, place, transfer.moving);
            const converted = widen(frame, row, stored, row.type, result);
            return deliver(frame, call, converted, this.visit.mode);
        }
        const mode = this.visit.mode;
        if (mode === null) throw new Error("A named place needs an access");
        const form = row.meaning;
        if (is<Present>(form) && form.temporary && mode.owned() && this.path.next === null) {
            return takePresent(frame, row, place, stored);
        }
        const input = read(frame, node, place, mode);
        return this.path.next === null ? widen(frame, row, stored, row.type, input) : input;
    }
}

export class Selection implements ImplicitlyCopyable {
    readonly project: Project;
    readonly suffix: Id<Segment>;
    readonly choice: Choice;

    constructor(project: Project, suffix: Id<Segment>, choice: Choice) {
        this.project = project;
        this.suffix = suffix;
        this.choice = choice;
    }
}

export class Computed implements ImplicitlyCopyable {
    readonly project: Project;

    constructor(project: Project) { this.project = project; }
}

export class ConvertInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly to: TypeId;

    constructor(input: ExpressionId, to: TypeId) {
        this.input = input;
        this.to = to;
    }
}

export type Task = Snapshot | ConvertInput | Visit | Finish | Arm | Project | Selection | Computed;
