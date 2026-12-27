import { IdList } from "@base/identity/list";
import type { ClosureBuild } from "@core/operations/build";
import { type PlaceId, TargetStep } from "@core/storage/place";
import { CaptureSlot, type Slot, type SlotId } from "@core/storage/slot";
import type { TypeId } from "@types/rows/type-rows";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { slotRoot, stepAt, storageDepth } from "../../layout/model/place.js";
import { releaseName, stepName } from "../../layout/model/view.js";
import { runtimeUnwindClosure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Arrow, Element, type Expression, Member } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import { type ExpressionId, integer, member, reference } from "../frame/expression.js";
import { Closed } from "../frame/closed.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { incoming, Stored } from "../values/place.js";
import { assign, boxed, keyName, variable } from "../slots/result.js";
import type { Source } from "../frame/source.js";
import { Parts } from "../releases/unwind.js";

// The place with constants for its base and its indexes, so that it means the same later.
function pinned(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    let steps = new IdList<Expression>();
    let current = value;
    while (true) {
        const row = frame.link.tree.expressions.at(current);
        if (is<Member>(row)) {
            steps.append(current);
            current = row.object;
        } else if (is<Element>(row)) {
            steps.append(current);
            current = row.object;
        } else break;
    }
    let result = frame.keep(current, null);
    while (steps.count() !== 0) {
        const row = frame.link.tree.expressions.at(steps.pop());
        if (is<Member>(row)) result = member(frame.link.tree, result, row.name);
        else if (is<Element>(row)) {
            const index = frame.keep(row.index, null);
            result = frame.link.tree.expressions.add(new Element(result, index));
        }
    }
    return result;
}

// Whether a closure can use the place as it is: a whole variable, or a place that the closure around it uses already.
export function lasting(source: Source, homes: Homes, id: PlaceId): boolean {
    const place = source.place(id);
    const root = slotRoot(place);
    const depth = storageDepth(source.code.body.rows, source.layout.shapes, place, source.slot(root).type);
    if (source.slot(root).content.owned()) return depth === 0;
    if (!is<CaptureSlot>(source.slot(root).role) || homes.written(root)) return false;
    return depth === 1 && is<TargetStep>(stepAt(source.code.body.rows, place, 0));
}

// A loan for the closure that takes this temporary. From here on the temporary stands for the place.
export function keepPlace(frame: mut<Frame>, slot: SlotId, loan: Stored, whole: boolean): void {
    const value = whole ? loan.value : pinned(frame, loan.value);
    frame.storage.place(slot, value);
    const key = loan.key;
    if (key === null) return;
    const kept = frame.keep(key, null);
    frame.storage.setKey(slot, kept);
}

// What the body of a closure uses for a capture.
class Captured implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly home: ExpressionId;
    readonly key: ExpressionId | null;
    // The array that holds the capture.
    readonly box: ExpressionId | null;
    readonly released: boolean;

    constructor(slot: SlotId, stored: Stored, box: ExpressionId | null, released: boolean) {
        this.slot = slot;
        this.home = stored.value;
        this.key = stored.key;
        this.box = box;
        this.released = released;
    }
}

export type { Captured };

// A variable beside the closure, or the one that the value is in already.
function own(frame: mut<Frame>, inside: Source, homes: Homes, slot: SlotId, given: Stored): Stored {
    const name = inside.name(slot);
    if (homes.written(slot)) {
        const key = given.key;
        const value = variable(frame, name, given.value);
        return new Stored(value, key === null ? null : variable(frame, keyName(name), key));
    }
    if (!inside.slot(slot).content.owned()) return given;
    return new Stored(frame.keep(given.value, name), null);
}

// The captures of a closure in their order. `inside` is its body, and `homes` belongs to that body.
export function captured(frame: mut<Frame>, source: Source, inside: Source, homes: Homes, operation: ClosureBuild): List<Captured> {
    let result = createList<Captured>();
    for (let position: uint32 = 0; position < operation.captures.count; position += 1) {
        const from = source.code.body.rows.captures.at(source.code.body.rows.pool.at(operation.captures, position)).value;
        const slot = inside.code.body.rows.pool.at<Slot>(inside.code.body.captures, position);
        const row = inside.slot(slot);
        const given = incoming(frame, source, from, inside.node(slot));
        const releases = row.content.owned() && inside.layout.releasing.has(row.type);
        if (inside.boxed(slot)) {
            const box = boxed(frame, inside.name(slot), given.value);
            const zero = integer(frame.link.tree, 0);
            const home = frame.link.tree.expressions.add(new Element(box, zero));
            appendRow(result, new Captured(slot, new Stored(home, null), box, releases));
            continue;
        }
        const stored = own(frame, inside, homes, slot, given);
        appendRow(result, new Captured(slot, stored, null, releases));
    }
    return move(result);
}

// Puts the captures into the frame of the closure.
export function install(frame: mut<Frame>, captures: List<Captured>): void {
    for (let position: uint32 = 0; position < rowCount(captures); position += 1) {
        const row = rowAt(captures, position);
        frame.storage.place(row.slot, row.home);
        const key = row.key;
        if (key !== null) frame.storage.setKey(row.slot, key);
        const box = row.box;
        if (box !== null) frame.storage.setBox(row.slot, box);
    }
}

// Whether the closure has something to release.
export function owns(captures: List<Captured>): boolean {
    for (let position: uint32 = 0; position < rowCount(captures); position += 1) if (rowAt(captures, position).released) return true;
    return false;
}

// Gives the closure the function that releases its captures, the last one first. If a value of its type can own another one
// of this type, that function is the step, and `release` starts the loop.
export function setRelease(frame: mut<Frame>, inside: Source, captures: List<Captured>, type: TypeId, closure: ExpressionId): void {
    const types = new Closed(inside.program, inside.layout);
    let parts = new Parts(types, type);
    for (let position = rowCount(captures); position > 0; position -= 1) {
        const row = rowAt(captures, position - 1);
        if (row.released) parts.add(frame.link, inside.slot(row.slot).type, row.home);
    }
    const grouped = inside.layout.releasing.group(type) !== null;
    let inputs = new IdList<Binding>();
    if (grouped) inputs.append(frame.link.tree.bindings.add(new Binding("work")));
    const work = grouped ? reference(frame.link.tree, inputs.at(0)) : null;
    const statements = parts.finish(frame.link, work);
    const body = frame.link.tree.block(statements);
    const parameters = frame.link.tree.bindings.run(inputs);
    const release: ExpressionId = frame.link.tree.expressions.add(new Arrow(new Routine(parameters, body), false, false));
    const target = member(frame.link.tree, closure, grouped ? stepName : releaseName);
    assign(frame, target, release);
    if (!grouped) return;
    const binding = frame.link.runtime(runtimeUnwindClosure);
    const loop = reference(frame.link.tree, binding);
    const start = member(frame.link.tree, closure, releaseName);
    assign(frame, start, loop);
}
