import {
    ArmValue,
    Cast,
    Element as AtIndex,
    Field,
    Member,
    Projection as Access,
    Read as BindingRead,
    SharedField,
} from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import { SelectPlace } from "../../core/bodies/structure.js";
import { Arena } from "../../base/identity/arena.js";
import type { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import {
    ArmStep,
    FieldStep,
    MemberField,
    Place,
    type PlaceId,
    SharedStep,
    type Step,
    TargetStep,
} from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    Building,
    Element,
    Present,
    Projection,
    View,
    type ExpressionId,
    Read,
} from "../../typing/rows/expressions.js";
import { building } from "../frame/construction.js";
import type { Frame } from "../frame/frame.js";

// The slot of the closure that stands for this place. A view is a use of the place below it.
function captured(frame: Frame, rows: TypedRows, id: ExpressionId): SlotId | null {
    const subject = frame.retained(id);
    if (subject !== null) {
        return subject;
    }
    if (!frame.encloses() || is<View>(rows.expressions.at(id).meaning)) {
        return null;
    }
    const region = rows.places.at(id);
    return region === null ? null : frame.captured(region);
}

export function rootOf(frame: Frame, rows: TypedRows, leaf: ExpressionId): ExpressionId {
    let current = leaf;
    while (true) {
        if (captured(frame, rows, current) !== null) {
            return current;
        }
        const part = rows.expressions.at(current).meaning;
        if (is<Projection>(part)) {
            current = part.base;
        } else if (is<Element>(part)) {
            current = part.base;
        } else if (is<View>(part)) {
            current = part.base;
        } else {
            return current;
        }
    }
}

export function indexed(frame: Frame, rows: TypedRows, leaf: ExpressionId): boolean {
    let current = leaf;
    while (true) {
        if (captured(frame, rows, current) !== null) {
            return false;
        }
        const part = rows.expressions.at(current).meaning;
        if (is<Projection>(part)) {
            current = part.base;
        } else if (is<View>(part)) {
            current = part.base;
        } else {
            return is<Element>(part);
        }
    }
}

export function named(frame: Frame, rows: TypedRows, root: ExpressionId): SlotId | null {
    const own = captured(frame, rows, root);
    if (own !== null) {
        return own;
    }
    const value = rows.expressions.at(root).meaning;
    if (is<Read>(value)) {
        return frame.slot(value.local);
    }
    return is<Building>(value) ? building(frame) : null;
}

export function through(frame: mut<Frame>, slot: SlotId): PlaceId {
    const row: Slot = frame.builder.rows.slots.at(slot);
    if (row.content.owned()) {
        return frame.builder.place(slot);
    }
    const step = frame.builder.rows.steps.add(new TargetStep(row.type));
    const path = frame.builder.rows.pool.single(step);
    return frame.builder.rows.places.add(new Place(slot, path, row.type));
}

function field(frame: mut<Frame>, rows: TypedRows, part: Projection, type: TypeId): FieldStep | SharedStep {
    const shared = part.shared;
    if (shared === null) {
        return new FieldStep(part.position, type);
    }
    let members = new IdList<MemberField>();
    for (let position: uint32 = 0; position < shared.count; position += 1) {
        const member = rowAt(rows.members, shared.first + position);
        members.append(frame.builder.rows.members.add(new MemberField(member.type, member.position)));
    }
    return new SharedStep(shared.text, type, frame.builder.rows.pool.run(members));
}

// Within one segment the syntax points towards the root. Emit the steps in the other direction.
function append(frame: mut<Frame>, rows: TypedRows, path: mut<IdList<Step>>, leaf: ExpressionId, cell: boolean): void {
    const first = path.count();
    let current = leaf;
    while (captured(frame, rows, current) === null) {
        const row = rows.expressions.at(current);
        const part = row.meaning;
        if (is<View>(part)) {
            if (!frame.admit(row.node)) {
                return;
            }
            if (part.payload) {
                path.append(frame.builder.rows.steps.add(new ArmStep(row.type)));
            }
            current = part.base;
            continue;
        }
        if (is<Element>(part)) {
            path.append(frame.index(current));
            current = part.base;
            continue;
        }
        if (is<Present>(part)) {
            if (part.payload) {
                path.append(frame.builder.rows.steps.add(new ArmStep(row.type)));
            }
            break;
        }
        if (!is<Projection>(part)) {
            break;
        }
        if (!frame.admit(row.node)) {
            return;
        }
        if ((!cell || !current.same(leaf)) && !part.rights.content.owned()) {
            path.append(frame.builder.rows.steps.add(new TargetStep(row.type)));
        }
        const step = field(frame, rows, part, row.type);
        path.append(frame.builder.rows.steps.add(step));
        current = part.base;
    }
    path.reverseFrom(first);
}

function start(frame: mut<Frame>, root: SlotId): IdList<Step> {
    let path = new IdList<Step>();
    const slot: Slot = frame.builder.rows.slots.at(root);
    if (!slot.content.owned()) {
        path.append(frame.builder.rows.steps.add(new TargetStep(slot.type)));
    }
    return move(path);
}

export function projected(
    frame: mut<Frame>,
    rows: TypedRows,
    leaf: ExpressionId,
    root: SlotId,
    cell: boolean,
): PlaceId {
    const row = rows.expressions.at(leaf);
    const view = row.meaning;
    if (!is<Projection | View | Present | Element>(view) || captured(frame, rows, leaf) !== null) {
        const input = through(frame, root);
        // A retained switch subject replaces the evaluation, not a refinement made by an earlier case.
        if (is<View>(view) && view.payload && !frame.builder.rows.places.at(input).type.same(row.type)) {
            const arm = frame.builder.rows.steps.add(new ArmStep(row.type));
            return extended(frame, input, arm, row.type);
        }
        return input;
    }
    let type = row.type;
    if (is<View>(view) && !view.payload) {
        type = rows.expressions.at(view.base).type;
    }
    if (is<Present>(view) && !view.payload) {
        type = rows.expressions.at(view.source).type;
    }
    let path = start(frame, root);
    append(frame, rows, path, leaf, cell);
    const steps = frame.builder.rows.pool.run(path);
    return frame.builder.rows.places.add(new Place(root, steps, type));
}

// A projection of a conditional applies to the selected arm. Both arms share the remaining steps.
export class Segment implements ImplicitlyCopyable {
    readonly leaf: ExpressionId;
    readonly next: Id<Segment> | null;

    constructor(leaf: ExpressionId, next: Id<Segment> | null) {
        this.leaf = leaf;
        this.next = next;
    }

    place(frame: mut<Frame>, rows: TypedRows, root: SlotId, segments: Arena<Segment>): PlaceId {
        if (this.next === null) {
            return projected(frame, rows, this.leaf, root, false);
        }
        let path = start(frame, root);
        let leaf = this.leaf;
        append(frame, rows, path, leaf, false);
        let next: Id<Segment> | null = this.next;
        while (next !== null && !frame.stopped()) {
            const suffix: Segment = segments.at(next);
            leaf = suffix.leaf;
            append(frame, rows, path, leaf, false);
            next = suffix.next;
        }
        const steps = frame.builder.rows.pool.run(path);
        return frame.builder.rows.places.add(new Place(root, steps, rows.expressions.at(leaf).type));
    }
}

// The place inside another one.
export function extended(frame: mut<Frame>, parent: PlaceId, step: Id<Step>, type: TypeId): PlaceId {
    const outer: Place = frame.builder.rows.places.at(parent);
    const root = outer.root;
    let path = new IdList<Step>();
    for (let position: uint32 = 0; position < outer.steps.count; position += 1) {
        path.append(frame.builder.rows.pool.at(outer.steps, position));
    }
    path.append(step);
    const steps = frame.builder.rows.pool.run(path);
    return frame.builder.rows.places.add(new Place(root, steps, type));
}

export function pathKind(
    frame: mut<Frame>,
    rows: TypedRows,
    id: ExpressionId,
): BindingRead | Access<Child> | Cast<Child> {
    const row = rows.expressions.at(id);
    const slot = named(frame, rows, id);
    if (slot !== null) {
        return new BindingRead(frame.builder.binding(slot), frame.builder.acquisition(null));
    }
    const part = row.meaning;
    const payload = (is<View>(part) && part.payload) || (is<Present>(part) && part.payload);
    if (!is<Projection | Element>(part) && !payload) {
        const take = frame.builder.acquisition(null) ?? frame.builder.point(new SelectPlace());
        return new Cast<Child>(frame.occurrences.child(take), null, null);
    }
    const base = frame.occurrences.child(frame.builder.point(new SelectPlace()));
    if (is<Projection>(part)) {
        const shared = part.shared;
        if (shared === null) {
            return new Access<Child>(base, new Field(part.position), frame.builder.acquisition(null));
        }
        let members = createList<Member>();
        for (let i: uint32 = 0; i < shared.count; i += 1) {
            const member = rowAt(rows.members, shared.first + i);
            appendRow(members, new Member(member.type, member.position));
        }
        return new Access<Child>(
            base,
            new SharedField(shared.text, row.type, move(members)),
            frame.builder.acquisition(null),
        );
    }
    if (is<Element>(part)) {
        const bounds = frame.occurrences.bounds(frame.builder);
        const index = frame.occurrences.child(bounds);
        return new Access<Child>(base, new AtIndex<Child>(index, bounds), frame.builder.acquisition(bounds));
    }
    return new Access<Child>(base, new ArmValue(row.type), frame.builder.acquisition(null));
}
