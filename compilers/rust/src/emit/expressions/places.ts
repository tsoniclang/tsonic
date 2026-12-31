import { proceed } from "../statements/exits.js";
import { Id } from "@base/identity/id";
import { type TypeId, type TypeRow, readPassing } from "@types/rows/type-rows";
import { MachineTarget, projection } from "@core/operations/machine";
import { Call, type ExpressionKind, Field as Member, Projection, Read } from "@core/bodies/expressions";
import { Callable, ConstructorBody, type Invocation } from "@program/targets/control/bodies";
import {
    ArmPath,
    CopyValue,
    Deref,
    FieldPath,
    Immediate,
    Lend,
    type Location,
    MoveValue,
    SavedIndex,
    SelectOnly,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import {
    Address,
    Cloned,
    Element,
    Extract,
    Field,
    Filled,
    Global,
    IfValue,
    Load,
    Method,
    FunctionValue as NativeFunction,
    ObjectValue,
    Optional,
    Part,
    Payload,
    Variable,
    Vector,
} from "../../tree/expression.js";
import { fieldPath } from "../../layout/packed.js";
import { absence } from "../../layout/union.js";
import { kindArray, kindCallable, kindInterface, kindList, kindUnion } from "@types/domains/domains";
import { storedView } from "../values/union.js";
import { resultPassing } from "../../layout/loan.js";
import type { Source } from "../frame/source.js";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { identity } from "../../layout/class.js";
import type { Binding } from "../../tree/binding.js";
import { Hold } from "../../tree/statement.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { ArmSource, common, patternPath, selectArm } from "../values/arm.js";
import { eventAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { BindingRef } from "@core/bodies/structure";
import { converts, fieldPlace, readStored } from "../values/storage.js";
import type { ModuleConstantKey } from "@core/storage/key";
import { concat, decimal } from "../../platform/format.js";

export function receiverField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    index: uint32,
    write: boolean,
): ExpressionId {
    const type = page.body.binding(receiver).type;
    const name = fieldPath(page.program, page.layout.fields, type, index);
    const owner = frame.name(receiver);
    const part = frame.part(receiver, index);
    const whole = frame.assembled;
    let place = new Part(owner, part, name, write, whole);
    const forms = new Forms(page.program, page.layout);
    place.structure = patternPath(frame.tree, forms, type, index);
    return frame.expression(place);
}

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
    if (take || write) {
        frame.tree.markWrite(slot);
    }
    const selected = frame.expression(new Method(home, take ? "take" : write ? "as_mut" : "as_ref"));
    const owner = frame.expression(new Method(selected, "unwrap"));
    return take ? owner : frame.expression(new Load(owner, true));
}

export function moduleConstant(frame: mut<Frame>, page: Source, key: Id<ModuleConstantKey>): ExpressionId {
    frame.tree.usage.name(concat("crate::tsonic_types::VALUE_", decimal(key.position)));
    return frame.expression(new Global(key.position, false, page.layout.lazyConstants.at(key.position) !== 0));
}

// A named constant stays its own pattern. Text has no constant that a pattern could name.
export function namedConstant(frame: mut<Frame>, page: Source, key: Use): ExpressionId | null {
    const source = page.body.expression(key.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    if (!is<Read>(kind) || is<BindingRef>(kind.root) || !page.program.types.kind(source.type).numeric()) {
        return null;
    }
    if (page.layout.selection.constantLoanEscapes(kind.root)) {
        return null;
    }
    return moduleConstant(frame, page, kind.root);
}

export function location(frame: mut<Frame>, page: Source, place: Location): ExpressionId {
    const root = place.root;
    const value = is<BindingRef>(root) ? frame.local(root) : moduleConstant(frame, page, root);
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
                const home = frame.separated.find(root.position, part.index) ?? frame.existingPart(root, part.index);
                if (home !== null) {
                    result = frame.tree.read(home);
                    type = part.type;
                    continue;
                }
            }
            result = fieldPlace(frame.tree, forms, result, type, part.index);
        } else if (is<SavedIndex>(part)) {
            const key = part.index;
            const index = is<BindingRef>(key) ? frame.local(key) : constant(frame.tree, forms, key);
            if (index === null) {
                throw new Error("Missing Rust array selector");
            }
            const fixed = page.program.types.kind(type).same(kindArray);
            result = indexedPlace(frame, result, index, fixed);
        } else if (is<Deref>(part)) {
            if (previousReference || frame.tree.isReference(result) || page.layout.pointer(type, readPassing)) {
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
    const native = frame.tree.expressionAt(value);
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

// Whether the use reads a field that holds a changing loan. Such a loan does not copy.
function changingField(page: Source, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    if (!is<Projection<Use>>(kind) || !is<Member>(kind.part)) {
        return false;
    }
    const fields = page.program.fieldsOf(page.body.expression(kind.base.expression).type);
    if (fields === null) {
        return false;
    }
    return page.program.field(page.program.at(fields, kind.part.position)).content.mutable();
}

// A union has no pointer form. A place of it that is only read stays a place.
export function readsUnion(page: Source, use: Use): boolean {
    const type = page.body.expression(use.expression).type;
    return use.mode.read() && use.save === null && use.place !== null && page.program.types.kind(type).same(kindUnion);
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
        // A selected place has followed the address already.
        return page.layout.pointer(member.type, member.content) && !is<Load>(frame.tree.expressionAt(value));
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
            page.layout.pointer(expression.type, resultPassing(page.program.types.resultBinding(signature).access))
        );
    }
    return page.layout.pointer(expression.type, signature.content);
}

// The name of the field at the start of the path, when it has left its holder.
export function separatedHome(frame: Frame, place: Location): Id<Binding> | null {
    const root = place.root;
    if (!is<BindingRef>(root) || rowCount(place.path) === 0) {
        return null;
    }
    const head = rowAt(place.path, 0);
    return is<FieldPath>(head) ? frame.separated.find(root.position, head.index) : null;
}

// Rust takes a mutable place through every owner up to the first stored address. An item of a list
// and an arm are reached by a mutable access of their own, so the root changes even before that address.
export function markPlace(frame: mut<Frame>, page: Source, place: Location, whole: boolean): void {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return;
    }
    const form = page.body.form;
    if (!frame.assembled && is<ConstructorBody>(form) && form.receiver.position === root.position) {
        return;
    }
    let changesRoot = rowCount(place.path) !== 0 || whole;
    let type = page.body.binding(root).type;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<Deref>(part)) {
            changesRoot = false;
            break;
        }
        if (!is<FieldPath>(part) && !(is<SavedIndex>(part) && page.program.types.kind(type).same(kindArray))) {
            break;
        }
        type = is<FieldPath>(part) ? part.type : is<SavedIndex>(part) ? part.type : type;
    }
    if (changesRoot) {
        const name = separatedHome(frame, place) ?? frame.name(root);
        frame.tree.markWrite(name);
    }
}

// The arms that the path selects belong to one owner. Taking them takes the owner.
function armsOnly(place: Location): boolean {
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        if (!is<ArmPath>(rowAt(place.path, i))) {
            return false;
        }
    }
    return rowCount(place.path) !== 0;
}

// Whether the place that holds the arms has an end of its own, such as a field of a finisher's receiver.
function ownerEnds(page: Source, place: Location): boolean {
    let type: TypeId | null = null;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (!is<ArmPath>(part)) {
            type = is<FieldPath>(part) ? part.type : is<SavedIndex>(part) ? part.type : null;
        }
    }
    return type !== null && page.layout.ends(type);
}

// A moved arm leaves its owner. An owner with an end of its own stays usable for that end,
// so an optional place gives up its contents and an occupied home gives up itself.
function takeArm(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const place: borrow<Location | null> = use.place;
    let owner = value;
    let takes = false;
    if (place !== null && is<BindingRef>(place.root) && page.body.binding(place.root).mode.owned()) {
        const root = place.root;
        const manual = frame.tree.bindings.at(frame.name(root)).manual || frame.guardedSave(root);
        if (manual && armsOnly(place)) {
            const home = ownerValue(frame, root, true, false);
            owner = selectPlace(frame, page, place, home, false);
        } else {
            takes = !manual && (rowAt(frame.storage, root.position).explicitEnd || ownerEnds(page, place));
        }
        const optional = frame.tree.expressionAt(owner);
        takes = takes && (is<Payload>(optional) || (is<Extract>(optional) && optional.tag.optional));
        if (takes) {
            const name = frame.name(root);
            frame.tree.markWrite(name);
        }
    }
    const selected = frame.tree.expressionAt(owner);
    if (is<Payload>(selected)) {
        const held = takes ? frame.expression(new Method(selected.owner, "take")) : selected.owner;
        const content = frame.expression(new Method(held, "unwrap"));
        return selected.boxed ? frame.expression(new Method(content, "into_inner")) : content;
    }
    if (is<Extract>(selected)) {
        const held = takes ? frame.expression(new Method(selected.value, "take")) : selected.value;
        return frame.expression(new Extract(held, selected.tag, false, true, selected.boxed));
    }
    return value;
}

// The place that a store or a mutable loan reaches, with the write marked at its root.
function changedPlace(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    selected: ExpressionId,
): ExpressionId {
    const place: borrow<Location | null> = projectionPlace(page, use);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    let selectedPlace = selected;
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
                // The store marks its own place, and only when it is reached.
                if (!is<SelectOnly>(use.access)) {
                    markPlace(frame, page, place, true);
                }
            } else if (is<Lend>(use.access) && rowCount(place.path) !== 0) {
                const head = rowAt(place.path, 0);
                if (is<FieldPath>(head)) {
                    const part = frame.part(root, head.index);
                    frame.tree.markWrite(part);
                }
            }
            if (rowCount(place.path) !== 0 && is<Read | Projection<Use>>(kind)) {
                const base =
                    separatedHome(frame, place) === null ? ownerValue(frame, root, false, true) : frame.local(root);
                selectedPlace = selectPlace(frame, page, place, base, true);
            } else if (is<SelectOnly>(use.access) && frame.tree.isReference(value)) {
                selectedPlace = frame.tree.dereference(value);
            }
        }
    }
    return selectedPlace;
}

// The local whose value stands in storage that the writer fills and empties itself, or the object of a constructor.
function manualSlot(frame: Frame, page: Source, read: Read): BindingRef | null {
    const name = read.root;
    if (!is<BindingRef>(name)) {
        return null;
    }
    const form = page.body.form;
    const built = is<ConstructorBody>(form) && form.receiver.position === name.position;
    return built || frame.tree.bindings.at(frame.name(name)).manual ? name : null;
}

export function observe(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const observation = eventAt(page.body, use.observe);
    proceed(frame, page, observation.point);
    const place: borrow<Location | null> = projectionPlace(page, use);
    const used: borrow<Location | null> = use.place;
    if (use.separated !== null && (used === null || separatedHome(frame, used) === null)) {
        throw new Error("A separated field has no name at this use");
    }
    const expression = page.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
    if (converts(frame.tree, value) && !use.mode.mutable()) {
        const stored = readStored(frame.tree, value);
        return page.layout.pointer(expression.type, use.mode) && !is<SelectOnly>(use.access)
            ? borrowPlace(frame, page, use, stored, true)
            : stored;
    }
    let selectedPlace = value;
    const slot = is<Read>(kind) ? manualSlot(frame, page, kind) : null;
    if (slot !== null) {
        if (is<MoveValue>(use.access)) {
            return ownerValue(frame, slot, true, false);
        }
        if (use.mode.mutable() && !is<SelectOnly>(use.access)) {
            selectedPlace = ownerValue(frame, slot, false, true);
        }
    }
    selectedPlace = changedPlace(frame, page, use, value, selectedPlace);
    if (is<SelectOnly>(use.access)) {
        return selectedPlace;
    }
    if (is<Lend>(use.access)) {
        const saved = use.save;
        if (saved !== null && page.body.binding(saved).mode.owned()) {
            return selectedPlace;
        }
        if (!is<Immediate>(use.activation)) {
            return selectedPlace;
        }
        if (readAddress(frame, page, use, selectedPlace)) {
            if (
                use.mode.read() &&
                !page.layout.pointer(expression.type, use.mode) &&
                page.layout.bitwise(expression.type)
            ) {
                // A loan of a scalar is the value itself.
                return frame.tree.dereference(selectedPlace);
            }
            // A local that takes the changing loan of a field would move it out of its owner.
            // So would a reading loan. A direct argument is lent again by Rust itself.
            const direct = saved === null && use.mode.mutable();
            if (direct || !is<Field>(frame.tree.expressionAt(selectedPlace)) || !changingField(page, use)) {
                return selectedPlace;
            }
            const content = frame.tree.dereference(selectedPlace);
            return borrowPlace(frame, page, use, content, true);
        }
        if (!page.layout.pointer(expression.type, use.mode)) {
            return selectedPlace;
        }
        // A reference-class literal must have a distinct address even when
        // Rust could promote its constant fields into a single static.
        if (is<ObjectValue>(frame.tree.expressionAt(selectedPlace)) && identity(page.program, expression.type)) {
            const home = frame.fresh();
            frame.statement(new Hold(home, selectedPlace));
            selectedPlace = frame.tree.read(home);
        }
        return borrowPlace(frame, page, use, selectedPlace, true);
    }
    if (is<MoveValue>(use.access)) {
        const selected = frame.tree.expressionAt(value);
        if (is<Payload | Extract>(selected)) {
            return takeArm(frame, page, use, value);
        }
    }
    if (
        is<CopyValue>(use.access) &&
        use.mode.read() &&
        use.save === null &&
        page.layout.pointer(page.body.expression(use.expression).type, use.mode)
    ) {
        if (readAddress(frame, page, use, value)) {
            return value;
        }
        const selected = frame.tree.expressionAt(value);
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
    if (is<CopyValue>(use.access) && readsUnion(page, use)) {
        // The read enum lends each arm out of this place.
        return observed;
    }
    if (
        is<CopyValue>(use.access) &&
        (loan || !use.last || is<Global>(frame.tree.expressionAt(observed))) &&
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
    const source = frame.tree.expressionAt(value);
    const callable = is<NativeFunction>(source) && source.form.pointer && frame.directTarget(id) === null;
    const none = is<Optional>(source) && source.value === null;
    const binding = page.body.binding(id);
    const kind = page.program.types.kind(binding.type);
    const contract = kind.same(kindInterface);
    const vector =
        is<Vector>(source) &&
        (source.elements.count === 0 ||
            ((kind.same(kindArray) || kind.same(kindList)) &&
                coercedItem(page, page.program.types.argument(binding.type, 0))));
    const changing = is<Variable>(source) && binding.mode.read() && frame.lentChange(page, source.name);
    let held = value;
    if (changing) {
        const lent = frame.tree.dereference(value);
        held = frame.expression(new Address(lent, false, true));
    }
    let initialized = new Hold(frame.name(id), held);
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
