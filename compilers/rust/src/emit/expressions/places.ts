import { receiverField } from "./construction.js";
import { proceed } from "../statements/exits.js";
import { Id } from "@base/identity/id";
import { readPassing, type TypeRow, type TypeId } from "@types/rows/type-rows";
import { MachineTarget, projection } from "@core/operations/machine";
import { type ExpressionKind, Call, Projection, Field as Member, Read } from "@core/bodies/expressions";
import { Callable, type Invocation } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import { MoveValue } from "@program/targets/control/events";
import {
    Payload,
    Method,
    Extract,
    Filled,
    Vector,
    Optional,
    IfValue,
    FunctionValue as NativeFunction,
} from "../../tree/expression.js";
import { ConstructorBody } from "@program/targets/control/bodies";
import { absence } from "../../layout/union.js";
import { kindUnion, kindInterface, kindList, kindCallable } from "@types/domains/domains";
import { storedView } from "../values/union.js";
import { kindArray } from "@types/domains/domains";
import { pointer } from "../../layout/loan.js";
import type { Source } from "../frame/source.js";
import { is, Error, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    SelectOnly,
    Immediate,
    FieldPath,
    SavedIndex,
    ArmPath,
    Deref,
    Lend,
    CopyValue,
} from "@program/targets/control/events";
import { identity } from "../../layout/class.js";
import { Address, ObjectValue, Cloned, Element, Field, Global, Load } from "../../tree/expression.js";
import { Hold } from "../../tree/statement.js";
import { fieldPath } from "../../layout/packed.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { ArmSource, selectArm, common } from "../values/arm.js";
import { eventAt } from "../frame/events.js";

import type { borrow, mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Location, Use } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";

export function indexedPlace(
    frame: mut<Frame>,
    owner: ExpressionId,
    index: ExpressionId,
    fixed: boolean,
): ExpressionId {
    return frame.expression(new Element(owner, index, fixed));
}

export function ownerValue(frame: mut<Frame>, root: BindingRef, take: boolean, write: boolean): ExpressionId {
    const slot = frame.name(root);
    const home = frame.tree.receiverUse(slot, take, write);
    const binding = frame.tree.bindings.at(slot);
    if (!binding.manual || (binding.local === null && binding.capture === null && !frame.guardedSave(root))) {
        return home;
    }
    const selected = frame.expression(new Method(home, take ? "take" : write ? "as_mut" : "as_ref"));
    const owner = frame.expression(new Method(selected, "unwrap"));
    return take ? owner : frame.expression(new Load(owner, true));
}

export function location(frame: mut<Frame>, page: Source, place: Location): ExpressionId {
    const root = place.root;
    const value = is<BindingRef>(root)
        ? frame.local(root)
        : frame.expression(new Global(root.position, false, page.layout.lazyConstants.at(root.position) !== 0));
    return selectPlace(frame, page, place, value, false);
}
export function selectPlace(
    frame: mut<Frame>,
    page: Source,
    place: Location,
    value: ExpressionId,
    write: boolean,
): ExpressionId {
    const root = place.root;
    let type = is<BindingRef>(root) ? page.body.binding(root).type : page.program.constant(root).type;
    const forms = new Forms(page.program, page.layout);
    let result = value;
    let fieldReference = false;
    const form = page.body.form;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        const previousReference = fieldReference;
        fieldReference = false;
        if (is<FieldPath>(part)) {
            const fields = page.program.fieldsOf(type);
            if (fields !== null) {
                const member = page.program.field(page.program.at(fields, part.index));
                fieldReference = member.content.mutable();
            }
            if (i === 0 && is<BindingRef>(root)) {
                if (is<ConstructorBody>(form) && form.receiver.position === root.position) {
                    result = receiverField(frame, page, root, part.index, write);
                    type = part.type;
                    continue;
                }
                const home = frame.existingPart(root, part.index);
                if (home !== null) {
                    result = frame.tree.read(home);
                    type = part.type;
                    continue;
                }
            }
            const name = fieldPath(page.program, page.layout.fields, type, part.index);
            result = frame.expression(new Field(result, name));
        } else if (is<SavedIndex>(part)) {
            const key = part.index;
            const index = is<BindingRef>(key) ? frame.local(key) : constant(frame.tree, forms, key);
            if (index === null) {
                throw new Error("Missing Rust array selector");
            }
            const fixed = page.program.types.kind(type).same(kindArray);
            result = indexedPlace(frame, result, index, fixed);
        } else if (is<Deref>(part)) {
            if (
                previousReference ||
                frame.tree.isReference(result) ||
                pointer(page.program, type, readPassing, page.layout)
            ) {
                result = frame.expression(new Load(result, true));
            }
        } else {
            if (write && is<ArmPath>(part) && absence(page.program, part.type)) {
                return result;
            }
            const owner = new ArmSource(type, result, false, write);
            const arm = is<ArmPath>(part)
                ? selectArm(frame.tree, forms, owner, part.type)
                : common(frame.tree, forms, owner, part);
            if (arm === null) {
                throw new Error("Missing Rust projection");
            }
            result = arm;
        }
        type = is<FieldPath>(part)
            ? part.type
            : is<SavedIndex>(part)
              ? part.type
              : is<Deref>(part)
                ? part.type
                : is<ArmPath>(part)
                  ? part.type
                  : part.type;
    }
    return result;
}

export function projectionPlace(page: Source, use: Use): borrow<Location | null, use> {
    if (use.place !== null || !is<Lend>(use.access) || rowCount(use.support) !== 1) {
        return use.place;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    if (!is<Projection<Use>>(kind)) {
        return use.place;
    }
    const right = rowAt(use.support, 0);
    if (rowCount(right.part) !== 0 || !right.reborrow || (use.mode.mutable() && !right.rights.mutable())) {
        return use.place;
    }
    return right.backing;
}

export function borrowPlace(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    reference: boolean,
): ExpressionId {
    const type = page.body.expression(use.expression).type;
    const boxed = use.mode.read() && page.program.types.kind(type).same(kindInterface) && !page.layout.sliced(type);
    const native = frame.tree.expressions.at(value);
    if (boxed && is<Load>(native) && !native.safe) {
        return native.pointer;
    }
    const place = boxed ? frame.expression(new Load(value, true)) : value;
    return frame.expression(new Address(place, use.mode.mutable(), reference));
}

export function coercedItem(page: Source, type: TypeId): boolean {
    const kind = page.program.types.kind(type);
    return kind.same(kindInterface) || kind.same(kindCallable);
}

export function readAddress(frame: Frame, page: Source, use: Use, value: ExpressionId): boolean {
    if (frame.tree.isReference(value)) {
        return true;
    }
    const expression = page.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
    if (is<Projection<Use>>(kind) && is<Member>(kind.part)) {
        const base = page.body.expression(kind.base.expression).type;
        const fields = page.program.fieldsOf(base);
        if (fields === null) {
            return false;
        }
        const member = page.program.field(page.program.at(fields, kind.part.position));
        return pointer(page.program, member.type, member.content, page.layout);
    }
    if (!is<Call<Use, Invocation>>(kind)) {
        return false;
    }
    const signature = kind.target.signature;
    if (is<Id<TypeRow>>(signature)) {
        if (is<MachineTarget>(kind.target.target)) {
            return projection(kind.target.target) !== null;
        }
        return (
            is<Callable>(kind.target.target) &&
            pointer(page.program, expression.type, page.program.types.resultBinding(signature).access, page.layout)
        );
    }
    return pointer(page.program, expression.type, signature.content, page.layout);
}

export function observe(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const observation = eventAt(page.body, use.observe);
    proceed(frame, page, observation.point);
    const place: borrow<Location | null> = projectionPlace(page, use);
    const expression = page.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
    let selectedPlace = value;
    if (is<Read>(kind)) {
        const name = kind.root;
        const form = page.body.form;
        if (
            is<BindingRef>(name) &&
            (frame.tree.bindings.at(frame.name(name)).manual ||
                (is<ConstructorBody>(form) && form.receiver.position === name.position))
        ) {
            if (is<MoveValue>(use.access)) {
                return ownerValue(frame, name, true, false);
            }
            if (use.mode.mutable() && !is<SelectOnly>(use.access)) {
                selectedPlace = ownerValue(frame, name, false, true);
            }
        }
    }
    const backing: borrow<Location | null> = use.wholeBacking;
    if (place === null && use.mode.mutable() && is<Read>(kind) && backing !== null) {
        const root = backing.root;
        if (is<BindingRef>(root)) {
            const owner = frame.name(root);
            frame.tree.markWrite(owner);
        }
    }
    if (place !== null && (is<SelectOnly>(use.access) || use.mode.mutable())) {
        const root = place.root;
        if (is<BindingRef>(root)) {
            const form = page.body.form;
            const split = !frame.assembled && is<ConstructorBody>(form) && form.receiver.position === root.position;
            if (!split) {
                let changesRoot = rowCount(place.path) !== 0 || !is<SelectOnly>(use.access);
                for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
                    if (is<Deref>(rowAt(place.path, i))) {
                        changesRoot = false;
                        break;
                    }
                }
                if (changesRoot) {
                    const name = frame.name(root);
                    frame.tree.markWrite(name);
                }
            } else if (is<Lend>(use.access) && rowCount(place.path) !== 0) {
                const head = rowAt(place.path, 0);
                if (is<FieldPath>(head)) {
                    const part = frame.part(root, head.index);
                    frame.tree.markWrite(part);
                }
            }
            if (rowCount(place.path) !== 0 && is<Read | Projection<Use>>(kind)) {
                const base = ownerValue(frame, root, false, true);
                selectedPlace = selectPlace(frame, page, place, base, true);
            } else if (is<SelectOnly>(use.access) && frame.tree.isReference(value)) {
                selectedPlace = frame.tree.dereference(value);
            }
        }
    }
    if (is<SelectOnly>(use.access)) {
        return selectedPlace;
    }
    if (is<Lend>(use.access)) {
        const saved = use.save;
        if (saved !== null && page.body.binding(saved).mode.owned()) {
            return selectedPlace;
        }
        if (!is<Immediate>(use.activation) || readAddress(frame, page, use, selectedPlace)) {
            return selectedPlace;
        }
        if (!pointer(page.program, expression.type, use.mode, page.layout)) {
            return selectedPlace;
        }
        // A reference-class literal must have a distinct address even when
        // Rust could promote its constant fields into a single static.
        if (is<ObjectValue>(frame.tree.expressions.at(selectedPlace)) && identity(page.program, expression.type)) {
            const home = frame.fresh();
            frame.statement(new Hold(home, selectedPlace));
            selectedPlace = frame.tree.read(home);
        }
        return borrowPlace(frame, page, use, selectedPlace, true);
    }
    if (is<MoveValue>(use.access)) {
        const selected = frame.tree.expressions.at(value);
        if (is<Payload>(selected)) {
            const content = frame.expression(new Method(selected.owner, "unwrap"));
            return selected.boxed ? frame.expression(new Method(content, "into_inner")) : content;
        }
        if (is<Extract>(selected)) {
            return frame.expression(new Extract(selected.value, selected.tag, false, true, selected.boxed));
        }
    }
    if (
        is<CopyValue>(use.access) &&
        use.mode.read() &&
        use.save === null &&
        pointer(page.program, page.body.expression(use.expression).type, use.mode, page.layout)
    ) {
        if (readAddress(frame, page, use, value)) {
            return value;
        }
        const selected = frame.tree.expressions.at(value);
        if (is<Load>(selected) && selected.safe) {
            return selected.pointer;
        }
        return borrowPlace(frame, page, use, value, true);
    }
    if (
        is<CopyValue>(use.access) &&
        page.program.types.kind(expression.type).same(kindUnion) &&
        storedView(page, use)
    ) {
        // The payload is copied at conversion to the owner. The read enum
        // carries only loans and scalars.
        return value;
    }
    const loan = is<CopyValue>(use.access) && readAddress(frame, page, use, value);
    const observed = loan ? frame.tree.dereference(value) : value;
    if (
        is<CopyValue>(use.access) &&
        (loan || !use.last || is<Global>(frame.tree.expressions.at(observed))) &&
        !page.layout.bitwise(page.body.expression(use.expression).type) &&
        (use.place !== null || loan)
    ) {
        return frame.expression(new Cloned(observed));
    }
    return observed;
}

export function bindValue(
    frame: mut<Frame>,
    page: Source,
    id: BindingRef,
    value: ExpressionId,
    authored: boolean,
): void {
    const source = frame.tree.expressions.at(value);
    const callable = is<NativeFunction>(source) && source.form.pointer;
    const none = is<Optional>(source) && source.value === null;
    const binding = page.body.binding(id);
    const kind = page.program.types.kind(binding.type);
    const contract = kind.same(kindInterface);
    const vector =
        is<Vector>(source) &&
        (source.elements.count === 0 ||
            ((kind.same(kindArray) || kind.same(kindList)) &&
                coercedItem(page, page.program.types.argument(binding.type, 0))));
    let initialized = new Hold(frame.name(id), value);
    initialized.authored = authored;
    if (vector || callable || none || contract || is<Filled>(source) || (is<IfValue>(source) && kind.same(kindUnion))) {
        initialized.annotation = frame.type(page, id);
    }
    frame.statement(initialized);
}

export function save(frame: mut<Frame>, page: Source, id: BindingRef, value: ExpressionId): ExpressionId {
    bindValue(frame, page, id, value, false);
    return frame.local(id);
}
