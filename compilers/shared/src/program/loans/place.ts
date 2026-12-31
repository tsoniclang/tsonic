import type { Id } from "../../base/identity/id.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { Field } from "../../core/storage/layout.js";
import {
    ArmStep,
    FieldStep,
    type Place,
    type PlaceId,
    SharedStep,
    stepType,
    TargetStep,
} from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import { hasSeparateElements } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { LoanNodes } from "./nodes.js";
import type { Program } from "../rows/program.js";

// Where a place begins: the last loan on the way to it, or its root.
export class PlaceStart implements ImplicitlyCopyable {
    readonly node: uint32;
    // It is a loan.
    readonly lent: boolean;
    // The number of steps after it.
    readonly rest: uint32;
    // One of these steps goes into another object.
    readonly crosses: boolean;
    // None of them names a part: the place is the whole of what the loan refers to. An arm of a union is no part.
    readonly whole: boolean;

    constructor(node: uint32, lent: boolean, rest: uint32, crosses: boolean, whole: boolean) {
        this.node = node;
        this.lent = lent;
        this.rest = rest;
        this.crosses = crosses;
        this.whole = whole;
    }
}

export class LentField implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly field: Id<Field>;

    constructor(owner: TypeId, field: Id<Field>) {
        this.owner = owner;
        this.field = field;
    }
}

// The places of one body.
export class LoanPlaces {
    private readonly program: borrow<Program, program>;
    private readonly nodes: borrow<LoanNodes, nodes>;
    readonly rows: borrow<BodyRows, rows>;
    readonly body: uint32;

    constructor(program: Program, nodes: LoanNodes, rows: BodyRows, body: uint32) {
        this.program = program;
        this.nodes = nodes;
        this.rows = rows;
        this.body = body;
    }

    private root(place: Place): PlaceStart {
        const root = place.root;
        const node = is<Id<Slot>>(root) ? this.nodes.slot(this.body, root) : this.nodes.constant(root);
        return new PlaceStart(node, false, place.steps.count, false, true);
    }

    private rootType(place: Place): TypeId {
        const root = place.root;
        return is<Id<Slot>>(root) ? this.rows.slots.at(root).type : this.program.rows.moduleConstants.at(root).type;
    }

    private field(type: TypeId, position: uint32): Id<Field> {
        const fields = this.program.rows.fieldsOf(type);
        if (fields === null) {
            throw new Error("Missing layout of a class or a record with a field");
        }
        return this.program.rows.pool.at<Field>(fields, position);
    }

    private shared(type: TypeId): boolean {
        return this.program.rows.shared(type);
    }

    // Whether a member with this field is a class with shared objects.
    private common(step: SharedStep): boolean {
        for (let position: uint32 = 0; position < step.fields.count; position += 1) {
            if (this.shared(this.rows.members.at(this.rows.pool.at(step.fields, position)).member)) {
                return true;
            }
        }
        return false;
    }

    // A whole field need not be the whole place of the loan at its root.
    private lastField(id: PlaceId): LentField | null {
        const place = this.rows.places.at(id);
        const count = place.steps.count;
        if (count === 0) {
            return null;
        }
        const step = this.rows.steps.at(this.rows.pool.at(place.steps, count - 1));
        if (!is<FieldStep>(step)) {
            return null;
        }
        const owner =
            count === 1
                ? this.rootType(place)
                : stepType(this.rows.steps.at(this.rows.pool.at(place.steps, count - 2)));
        const field = this.field(owner, step.position);
        return new LentField(owner, field);
    }

    terminalField(id: PlaceId): LentField | null {
        const last = this.lastField(id);
        return last !== null && this.program.rows.fields.at(last.field).content.owned() ? last : null;
    }

    start(id: PlaceId): PlaceStart {
        const place = this.rows.places.at(id);
        let start = this.root(place);
        let type = this.rootType(place);
        // The slot or the field in which the next loan is.
        let holder = start.node;
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = this.rows.steps.at(this.rows.pool.at(place.steps, position));
            const kind = this.program.types.kind(type);
            const rest = place.steps.count - position - 1;
            if (is<TargetStep>(step)) {
                start = new PlaceStart(holder, true, rest, false, true);
            } else if (!is<ArmStep>(step)) {
                const other =
                    hasSeparateElements(kind) || this.shared(type) || (is<SharedStep>(step) && this.common(step));
                start = new PlaceStart(start.node, start.lent, start.rest, start.crosses || other, false);
                if (is<FieldStep>(step)) {
                    holder = this.nodes.field(this.field(type, step.position));
                }
            }
            type = stepType(step);
        }
        return start;
    }

    // The loan that a place itself holds, or null if there is a value in it.
    held(id: PlaceId): uint32 | null {
        const place = this.rows.places.at(id);
        const root = place.root;
        if (place.steps.count === 0) {
            return is<Id<Slot>>(root) && !this.rows.slots.at(root).content.owned()
                ? this.nodes.slot(this.body, root)
                : null;
        }
        const last = this.lastField(id);
        return last === null || this.program.rows.fields.at(last.field).content.owned()
            ? null
            : this.nodes.field(last.field);
    }
}
