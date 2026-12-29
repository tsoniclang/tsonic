import { Inferred, Assign, Evaluate, Variable } from "../../tree/statement.js";
import {
    CopyValue,
    type Suspension,
    FieldPath,
    ArmPath,
    SavedIndex,
    Lend,
    SelectOnly,
    MoveValue,
    type Location,
    type Use,
} from "@program/targets/control/events";
import { heldValue, heldAs, holding, type Frame } from "../frame/frame.js";
import { type borrow, is, type uint32, type mut } from "@platform/core";
import { type ExpressionKind, Read, SharedField } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import { loanForm, loanValue } from "../../layout/loan.js";
import { kindUnion, kindArray, kindList } from "@types/domains/domains";
import { widenValue, copiedArm, armOut } from "../values/arm.js";
import type { Reading } from "../frame/source.js";
import { rowAt, rowCount } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { fieldName, fieldAt } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { Subscript } from "../../tree/expression.js";
import { runtimeBox, runtimeKeep } from "../../runtime/catalog.js";
import { contentType } from "../types/typing.js";
import { constantOperand } from "../values/constant.js";
import { movedOut, onward } from "../slots/moved.js";
import {
    reference,
    integer,
    load,
    member,
    method0,
    method1,
    typeValue,
    invoke0,
    invoke1,
    type ExpressionId,
} from "../frame/expression.js";
import { BindingRef } from "@core/bodies/structure";

export function selectPlace(reading: Reading, frame: mut<Frame>, place: Location, value: ExpressionId): ExpressionId {
    const root = place.root;
    let type = is<BindingRef>(root) ? reading.body.binding(root).type : frame.link.program.constant(root).type;
    let selected = value;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const step = rowAt(place.path, i);
        if (is<FieldPath>(step)) {
            selected = projectField(frame, type, step.index, selected);
        } else if (is<SharedField>(step)) {
            selected = member(frame.link.tree, selected, fieldName(frame.link.program, type, step.name));
        } else if (is<SavedIndex>(step)) {
            const saved = step.index;
            const index = is<BindingRef>(saved)
                ? frame.local(saved)
                : constantOperand(frame.link, reading.program, saved);
            selected = frame.link.tree.addExpression(new Subscript(selected, index));
        } else if (is<ArmPath>(step)) {
            selected = armOut(frame.link, type, step.type, selected);
        } else if (i !== 0 || !is<BindingRef>(root)) {
            // location supplies the exposed binding. Only a nested loan still holds a pointer.
            selected = load(frame.link.tree, selected, null);
        }
        type = is<FieldPath>(step)
            ? step.type
            : is<SharedField>(step)
              ? step.type
              : is<SavedIndex>(step)
                ? step.type
                : is<ArmPath>(step)
                  ? step.type
                  : step.type;
    }
    return selected;
}

export function observe(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const node = reading.body.expression(use.expression);
    const type = node.type;
    const access = use.access;
    if (is<SelectOnly>(access) || is<Lend>(access)) {
        return value;
    }
    if (node.place === null) {
        return onward(frame.link, type, value);
    }
    if (is<MoveValue>(access)) {
        return takeOwner(reading, frame, use, value);
    }
    if (reading.program.types.kind(type).same(kindUnion) && readCarrier(reading, use)) {
        const form = loanForm(reading.program, type, false);
        if (!form.same(loanValue)) {
            return copiedArm(frame.link, type, form, value);
        }
    }
    if (plainType(frame.link.program, type)) {
        return value;
    }
    return method0(frame.link.tree, value, "copy");
}

export function save(reading: Reading, frame: mut<Frame>, id: BindingRef, value: ExpressionId): ExpressionId {
    const binding = reading.body.binding(id);
    const form = rowAt(frame.storage, id.position);
    const type = form.type;
    if (type === null) {
        frame.bind(id, value);
        return value;
    }
    const held = heldAs(frame.link, binding.type, binding.mode);
    let given = holding(frame.link, value, held);
    if (binding.storage.sharedCell) {
        const raw = contentType(frame.link, binding.type, binding.mode);
        const box = frame.link.runtime(runtimeBox);
        const container = frame.link.typeOf1(box, raw);
        const make = typeValue(frame.link.tree, container);
        given = invoke1(frame.link.tree, make, given);
    }
    const field = form.field;
    if (
        field === null &&
        frame.outer.at(id.position) === 0 &&
        (frame.kept(id) || (frame.body.canSuspend && binding.declaration !== null))
    ) {
        reserveHome(frame, id);
    }
    if (frame.kept(id)) {
        const place = frame.home(id);
        const fill = method1(frame.link.tree, place, "fill", given);
        frame.statement(new Evaluate(fill, true));
    } else if (field !== null) {
        const place = frame.home(id);
        frame.statement(new Assign(place, given));
    } else {
        const name = frame.name(id);
        if (!held.same(heldValue) && !binding.storage.sharedCell) {
            frame.statement(new Inferred(name, given, false));
        } else {
            frame.statement(new Variable(name, type, given));
        }
    }
    return frame.local(id);
}

export function location(reading: Reading, frame: mut<Frame>, place: Location): ExpressionId {
    const root = place.root;
    if (is<BindingRef>(root)) {
        const value = frame.local(root);
        return selectPlace(reading, frame, place, value);
    }
    const name = frame.link.constant(root);
    const value = reference(frame.link.tree, name);
    return selectPlace(reading, frame, place, value);
}

export function projectField(frame: mut<Frame>, type: TypeId, position: uint32, value: ExpressionId): ExpressionId {
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindArray) || kind.same(kindList)) {
        const index = integer(frame.link.tree, position);
        return frame.link.tree.addExpression(new Subscript(value, index));
    }
    const field = fieldAt(frame.link.program, type, position);
    const name = fieldName(frame.link.program, type, field.name);
    return member(frame.link.tree, value, name);
}

export function readCarrier(reading: Reading, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (!is<Read>(kind)) {
        return false;
    }
    const root = kind.root;
    if (!is<BindingRef>(root)) {
        return false;
    }
    const mode = reading.body.binding(root).mode;
    return !mode.owned() && !mode.mutable();
}

export function reserveBackings(reading: Reading, frame: mut<Frame>, use: Use | null): void {
    if (use === null || use.mode.owned()) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(use.support); i += 1) {
        const root = rowAt(use.support, i).backing.root;
        if (!is<BindingRef>(root) || !reading.body.binding(root).mode.owned()) {
            continue;
        }
        reserveHome(frame, root);
    }
}

export function savedOperand(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    id: BindingRef,
    value: ExpressionId,
): ExpressionId {
    const binding = reading.body.binding(id);
    const held = heldAs(frame.link, binding.type, binding.mode);
    let place = value;
    // A computed result can itself have a projected place. Only an
    // anonymous native temporary needs an explicit transfer here.
    if (binding.mode.owned() && (is<Lend>(use.access) || is<SelectOnly>(use.access))) {
        place = onward(frame.link, binding.type, value);
    }
    if (!held.same(heldValue) && (is<CopyValue>(use.access) || is<MoveValue>(use.access))) {
        place = loanBacking(reading, frame, use, value);
    }
    return save(reading, frame, id, place);
}

export function reserveHome(frame: mut<Frame>, root: BindingRef): void {
    const form = rowAt(frame.storage, root.position);
    const type = form.type;
    const guarded = form.guarded;
    if (type === null || !frame.reserve(root)) {
        return;
    }
    let container = type;
    if (!guarded) {
        const keep = frame.link.runtime(runtimeKeep);
        container = frame.link.typeOf1(keep, type);
    }
    const name = frame.name(root);
    const make = typeValue(frame.link.tree, container);
    const empty = invoke0(frame.link.tree, make);
    if (frame.body.canSuspend || guarded) {
        frame.prepend(root, new Variable(name, container, empty));
    } else {
        frame.statement(new Variable(name, container, empty));
    }
}

export function loanBacking(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const owner = backingOwner(reading, use);
    if (owner === null) {
        return use.save === null ? value : frame.temporary(value, false);
    }
    const type = reading.body.expression(use.expression).type;
    const target = reading.body.binding(owner).type;
    const place =
        !type.same(target) && reading.program.types.kind(target).same(kindUnion)
            ? widenValue(frame.link, type, target, value)
            : value;
    return save(reading, frame, owner, place);
}

export function backingOwner(reading: Reading, use: Use): BindingRef | null {
    if (use.mode.owned() || !(is<CopyValue>(use.access) || is<MoveValue>(use.access))) {
        return null;
    }
    const backing: borrow<Location | null> = use.wholeBacking;
    const saved = use.save;
    if (
        backing !== null &&
        is<BindingRef>(backing.root) &&
        (saved === null || backing.root.position !== saved.position) &&
        rowCount(backing.path) === 0 &&
        reading.body.binding(backing.root).mode.owned()
    ) {
        return backing.root;
    }
    return null;
}

export function takeOwner(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const node = reading.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    const place: borrow<Location | null> = node.place;
    let root: BindingRef | null = null;
    if (is<Read>(kind) && is<BindingRef>(kind.root)) {
        root = kind.root;
    } else if (place !== null && rowCount(place.path) === 0 && is<BindingRef>(place.root)) {
        root = place.root;
    }
    if (root !== null && frame.kept(root)) {
        const home = frame.home(root);
        return method0(frame.link.tree, home, "take");
    }
    return movedOut(frame.link, node.type, value);
}

export function savedUnion(reading: Reading, use: Use): TypeId | null {
    const saved = use.save === null ? backingOwner(reading, use) : use.save;
    if (saved === null) {
        return null;
    }
    const storage = reading.body.binding(saved);
    return storage.mode.owned() && reading.program.types.kind(storage.type).same(kindUnion) ? storage.type : null;
}

export function deliveredType(reading: Reading, use: Use): TypeId {
    const sum = savedUnion(reading, use);
    return sum === null ? reading.body.expression(use.expression).type : sum;
}
