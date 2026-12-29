import { Id } from "@base/identity/id";
import { ArmStep } from "@core/storage/place";
import { CaptureSlot, type Slot } from "@core/storage/slot";
import { Borrow, Copy, Move, type Transfer, Write } from "@core/operations/transfer";
import { Error, is, type mut } from "@platform/core";
import { kindString } from "@types/domains/domains";
import { ownedPassing, type TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { plainType } from "../../layout/shape.js";
import { tagged } from "../../layout/union.js";
import { runtimeFillplace } from "../../runtime/catalog.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import { requireLoanType, runtimeCall2 } from "../adapters/apply.js";
import { armOut, copiedArm, inUnion } from "../values/arm.js";
import { type ExpressionId, invoke1, method0, method1, typeValue } from "../frame/expression.js";
import { type Frame, heldAs, holding, literal, Result } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Scopes } from "../control/scope.js";
import type { Plan } from "../slots/plan.js";
import { occupied } from "../slots/access.js";
import { followed, movedOut, onward, still } from "../slots/moved.js";
import { Argument, assign, forStorage, give, lendInput, taken, whole } from "../slots/operand.js";
import { updatePart } from "../values/packed.js";
import { lentSpot, placeSpot, placeUntil, projection, Spot } from "../values/place.js";
import type { Source } from "../frame/source.js";
import { contentType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

// What a `Move` takes out of its place.
function moved(frame: mut<Frame>, source: Source, operation: Move): ExpressionId {
    const place = source.place(operation.place);
    const root = place.root;
    const count = place.steps.count;
    if (!is<Id<Slot>>(root)) {
        throw new Error("Expected a move from an owner");
    }
    if (count === 0) {
        return whole(frame, source, root);
    }
    const last = source.code.body.step(source.code.body.at(place.steps, count - 1));
    const before = is<ArmStep>(last) ? armBefore(frame, source, operation) : null;
    if (before !== null && is<ArmStep>(last)) {
        return armOut(frame.link, before.type, last.type, before.value);
    }
    const spot = placeSpot(frame, source, operation.place);
    return spot.packed !== null ? spot.value : movedOut(frame.link, spot.type, spot.value);
}

// The whole union around an arm that is moved out, as a value. Null if the arm can be read where it is.
function armBefore(frame: mut<Frame>, source: Source, operation: Move): Spot | null {
    const place = source.place(operation.place);
    const root = place.root;
    const row = source.code.body.place(operation.place);
    if (is<Id<Slot>>(root) && place.steps.count === 1) {
        const slot = source.slot(root);
        if (!slot.content.owned() || readable(frame.link, slot.type, row.type)) {
            return null;
        }
        return new Spot(whole(frame, source, root), slot.type, ownedPassing);
    }
    const spot = placeUntil(frame, source, operation.place, place.steps.count - 1);
    if (!spot.content.owned() || readable(frame.link, spot.type, row.type)) {
        return null;
    }
    return new Spot(movedOut(frame.link, spot.type, spot.value), spot.type, ownedPassing);
}

function readable(link: Link, union: TypeId, arm: TypeId): boolean {
    return plainType(link.program, arm) && !link.layout.releasing.has(union);
}

// A second value from a place. Mojo copies a few types by itself where it is needed.
export function copied(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const kind = link.program.types.kind(type);
    if (plainType(link.program, type)) {
        return value;
    }
    // A place without a name in the source is moved by what takes the value, so the copy is written.
    const given = onward(link, type, value);
    if (kind.same(kindString) && given.same(value)) {
        return value;
    }
    return method0(link.tree, value, "copy");
}

// A second value of what is in a place, also behind a loan that is no pointer.
function copyOf(link: mut<Link>, spot: Spot): ExpressionId {
    const form = loanForm(link.program, spot.type, false);
    if (spot.content.owned() || spot.content.mutable() || !form.whole) {
        // Only some of its arms can be copied.
        if (!tagged(link.program, spot.type) || link.program.implicit(spot.type)) {
            return copied(link, spot.type, spot.value);
        }
        const lent = method0(link.tree, spot.value, "lent");
        return inUnion(link, spot.type, lent);
    }
    return copiedArm(link, spot.type, form, spot.value);
}

function lend(frame: mut<Frame>, source: Source, operation: Borrow): ExpressionId {
    const spot = placeSpot(frame, source, operation.place);
    requireLoanType(frame.link, spot.type, source.slot(operation.result).type);
    return lentSpot(frame.link, spot, operation.access);
}

function write(frame: mut<Frame>, source: Source, variables: Variables, operation: Write): void {
    const place = source.place(operation.place);
    const root = place.root;
    if (is<Id<Slot>>(root) && place.steps.count === 0) {
        if (is<Id<Slot>>(operation.value) && source.forwardsPosition(operation.value)) {
            return;
        }
        if (source.named(root) !== null || frame.link.names.elements.positions.landing(source.body, root) !== null) {
            return;
        }
        const row = source.slot(root);
        const value = forStorage(frame, source, new Argument(operation.value, row.type, row.content), root);
        // A capture is a slot behind a pointer. After the move there is no value for assignment to end.
        if (
            row.content.owned() &&
            is<CaptureSlot>(row.role) &&
            (frame.link.layout.releasing.requiresPlan(row.type) || !occupied(source.code, frame.current))
        ) {
            const target = frame.variable(root);
            const filled = runtimeCall2(frame.link, runtimeFillplace, target, value);
            return frame.statement(new Evaluate(filled, true));
        }
        const late = frame.late || literal(frame.link.tree, value);
        return give(frame, source, variables, root, new Result(value, late));
    }
    const destination = projection(frame, source, operation.place, place.steps.count);
    const target = destination.spot;
    const value = forStorage(frame, source, new Argument(operation.value, target.type, target.content), null);
    if (destination.valid !== null) {
        // A failed device bound suppresses only the store. Its right operand still runs once.
        const type = contentType(frame.link, target.type, target.content);
        const saved = frame.keep(value, type);
        const start = frame.written();
        put(frame, target, saved);
        const statements = frame.cut(start);
        return frame.when(destination.valid, statements);
    }
    if (target.packed !== null) {
        return put(frame, target, value);
    }
    const made = is<Id<Slot>>(root) && source.object !== null && root.same(source.object);
    const staged = made && is<Id<Slot>>(root) && frame.space(root) !== null;
    // A retained end uses prepared. Otherwise leave automatic storage to
    // assignment. A manual union on a proven empty arm has no destructor.
    const first = !occupied(source.code, frame.current);
    const direct = first
        ? !staged && (made || followed(frame.link.tree, target.value))
        : !frame.link.layout.releasing.requiresPlan(target.type);
    if (!target.content.owned() || direct) {
        return put(frame, target, value);
    }
    const filled = runtimeCall2(frame.link, runtimeFillplace, target.value, value);
    frame.statement(new Evaluate(filled, true));
}

// Stores a value in a place that has one. A loan is stored as what the field holds.
export function put(frame: mut<Frame>, target: Spot, value: ExpressionId): void {
    const held = heldAs(frame.link, target.type, target.content);
    const type = contentType(frame.link, target.type, target.content);
    const path = target.packed;
    if (path !== null) {
        const whole = path.whole;
        if (whole === null) {
            const call = updatePart(frame.link, path, type, value);
            return frame.statement(new Evaluate(call, true));
        }
        const make = typeValue(frame.link.tree, whole);
        const packed = invoke1(frame.link.tree, make, value);
        return assign(frame, path.root, packed, whole, true);
    }
    const place = holding(frame.link, target.value, held);
    const given = holding(frame.link, value, held);
    const moves = !still(frame.link.program, target.type);
    assign(frame, place, given, type, moves);
}

export function transfer(frame: mut<Frame>, source: Source, variables: Variables, operation: Transfer): void {
    if (is<Move>(operation)) {
        const value = moved(frame, source, operation);
        const late = frame.late;
        return give(frame, source, variables, operation.result, new Result(value, late));
    }
    if (is<Copy>(operation)) {
        return copy(frame, source, variables, operation);
    }
    if (!is<Borrow>(operation) || source.named(operation.result) !== null) {
        return;
    }
    const value = lend(frame, source, operation);
    if (frame.link.names.elements.loan(source.body, operation.result)) {
        return frame.settle(operation.result, value);
    }
    const late = frame.late;
    give(frame, source, variables, operation.result, new Result(value, late));
}

function copy(frame: mut<Frame>, source: Source, variables: Variables, operation: Copy): void {
    if (source.named(operation.result) !== null) {
        return;
    }
    const spot = placeSpot(frame, source, operation.place);
    if (spot.packed !== null) {
        return give(frame, source, variables, operation.result, new Result(spot.value, false));
    }
    const spare = source.spare(frame.current, operation.result);
    // A scalar module constant has no native storage for a ref binding.
    const root = source.place(operation.place).root;
    const immediate = !is<Id<Slot>>(root) && plainType(source.program, spot.type);
    if (spare && !immediate && (!source.nested(operation.result) || !frame.late)) {
        const read = lendInput(frame, source, operation.result, spot.value);
        if (read !== null) {
            give(frame, source, variables, operation.result, new Result(read, true));
        }
        return;
    }
    const owned = source.slot(operation.result).content.owned();
    const value = spare || !owned ? spot.value : copyOf(frame.link, spot);
    const late = frame.late && value.same(spot.value);
    give(frame, source, variables, operation.result, new Result(value, late));
}

export function store(frame: mut<Frame>, source: Source, plan: Plan, scopes: mut<Scopes>, operation: Write): void {
    const id = frame.current;
    if (occupied(source.code, id) && scopes.endsOld(id)) {
        // A failing preparation uses its own edge. The old end has a different
        // route, including Install before any remaining owner can be ended.
        const store = prepared(frame, source, operation);
        scopes.close(frame);
        const statement = frame.link.tree.addStatement(store);
        return scopes.replace(frame, id, statement);
    }
    write(frame, source, plan.variables, operation);
    scopes.replace(frame, id, null);
}

// Hold the input once. Both Install paths refer to this same binding.
function prepared(frame: mut<Frame>, source: Source, operation: Write): Statement {
    const row = source.place(operation.place);
    const type = contentType(frame.link, row.type, ownedPassing);
    const given = taken(frame, source, operation.value);
    const kept = frame.keep(given, type);
    const value = movedOut(frame.link, row.type, kept);
    const root = row.root;
    const space = is<Id<Slot>>(root) && row.steps.count === 0 ? frame.space(root) : null;
    let store: Statement = new Evaluate(value, false);
    if (space !== null) {
        store = new Evaluate(method1(frame.link.tree, space, "fill", value), true);
    } else {
        const target = placeSpot(frame, source, operation.place);
        // Mojo would release what it has in a place that it follows. It follows a variable and the object of a constructor.
        const known =
            row.steps.count === 0 ||
            (is<Id<Slot>>(root) &&
                ((source.object !== null && root.same(source.object)) || frame.component(root, 0) !== null));
        store =
            known && followed(frame.link.tree, target.value)
                ? new Assign(target.value, value)
                : new Evaluate(runtimeCall2(frame.link, runtimeFillplace, target.value, value), true);
    }
    return store;
}
