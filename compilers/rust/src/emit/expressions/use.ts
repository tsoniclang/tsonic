import { type Requirements } from "@program/targets/needs/carry";
import { Choice, type Fact, Site } from "@program/targets/needs/need";
import { copyUse } from "../types/generic.js";
import { localMode } from "../frame/bindings.js";
import { readPassing } from "@types/rows/type-rows";
import { DetachTask } from "../../tree/choices.js";
import { Call, Start, Field as Member, Projection, Read, ThroughLoan } from "@core/bodies/expressions";
import { BindingRef, Point, samePoint } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    type PublishedExpression,
    ConstructorBody,
    signalReplacement,
    writtenSignal,
} from "@program/targets/control/bodies";
import type { Invocation } from "@program/targets/control/bodies";
import {
    ArmPath,
    CopyValue,
    FieldPath,
    Immediate,
    Lend,
    MoveValue,
    SavedIndex,
    SelectOnly,
} from "@program/targets/control/events";
import type { Location, Use } from "@program/targets/control/events";
import { kindUnion, kindNever } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { Prepared } from "../cleanup/input.js";
import { entryBlock, proceed, splitSignal } from "../cleanup/entries.js";
import {
    borrowPlace,
    ownerValue,
    projectionPlace,
    readAddress,
    save,
    selectPlace,
    separatedHome,
    markPlace,
    readsUnion,
} from "./places.js";
import { afterValue } from "./results.js";
import { eventAt, outcomesAt, handled } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { ArmSource } from "../values/arm.js";
import { atDestination, reachPlace } from "../values/held.js";
import { converts, readStored } from "../values/storage.js";
import { storedView, convertUnion, wholeArgument } from "../values/union.js";
import { identity } from "../../layout/class.js";
import { absence, nullable } from "../../layout/union.js";
import { ErrorAction, errorMessage } from "@core/operations/machine";
import {
    Extract,
    Launch,
    Field,
    Global,
    Instruction,
    Load,
    Method,
    ObjectValue,
    Optional,
    Part,
    Payload,
} from "../../tree/expression.js";
import { Hold, Evaluate } from "../../tree/statement.js";

// Whether the use reads a field that holds a changing loan. Such a loan does not copy.
function changingField(page: Source, use: Use): boolean {
    const kind: borrow<PublishedExpression> = page.body.expression(use.expression).kind;
    if (!is<Projection<Use>>(kind) || !is<Member>(kind.part)) {
        return false;
    }
    const fields = page.program.fieldsOf(page.body.expression(kind.base.expression).type);
    if (fields === null) {
        return false;
    }
    return page.program.field(page.program.at(fields, kind.part.position)).content.mutable();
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
    const place: borrow<Location | null> = page.body.place(use);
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
    const kind: borrow<PublishedExpression> = page.body.expression(use.expression).kind;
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
                    const part = frame.part(page, root, head.index);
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

function messageRead(part: Instruction): boolean {
    const operation = part.operation;
    return is<ErrorAction>(operation) && errorMessage.same(operation.action);
}

function readMessage(frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    if (use.mode.read() && use.save === null) {
        frame.tree.referenceResult(value);
        return value;
    }
    return frame.expression(new Method(value, "to_owned"));
}

export function observe(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const observation = eventAt(page.body, use.observe);
    proceed(frame, page, observation.point);
    const used: borrow<Location | null> = page.body.place(use);
    const part = frame.tree.expressionAt(value);
    if (is<Instruction>(part) && messageRead(part)) {
        return readMessage(frame, use, value);
    }
    if (is<Part>(part) && (!is<SelectOnly>(use.access) || (used !== null && rowCount(used.path) > 1))) {
        if (!part.whole) {
            frame.observedPart = true;
        }
        frame.tree.retainPart(part.local);
    }
    if (use.separated !== null && (used === null || separatedHome(frame, used) === null)) {
        throw new Error("A separated field has no name at this use");
    }
    const expression = page.body.expression(use.expression);
    const kind: borrow<PublishedExpression> = expression.kind;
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
    const initial = frame.initialRead;
    if (initial !== null && initial.position === use.expression.position && is<CopyValue>(use.access)) {
        if (!page.layout.pointer(expression.type, readPassing) || readAddress(frame, page, use, value)) {
            return value;
        }
        return borrowPlace(frame, page, use, value, true);
    }
    if (is<Lend>(use.access)) {
        return lendAtActivation(frame, page, use, selectedPlace);
    }
    const stable = use.sourceUnchanged && use.mode.read();
    if (!stable && is<MoveValue>(use.access)) {
        const selected = frame.tree.expressionAt(value);
        if (is<Payload | Extract>(selected)) {
            return takeArm(frame, page, use, value);
        }
        // Take the complete optional field as well as an individual arm. A later
        // conditional release or replacement still needs the field's storage.
        if (
            is<Field>(selected) &&
            used !== null &&
            is<BindingRef>(used.root) &&
            page.body.binding(used.root).mode.owned() &&
            page.program.types.kind(expression.type).same(kindUnion) &&
            nullable(page.program, expression.type) &&
            ownerEnds(page, used)
        ) {
            const name = frame.name(used.root);
            frame.tree.markWrite(name);
            return frame.expression(new Method(value, "take"));
        }
    }
    if (
        (stable || is<CopyValue>(use.access)) &&
        use.mode.read() &&
        use.save === null &&
        page.layout.pointer(expression.type, use.mode)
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
        storedView(frame, page, use)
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
    const root = used === null ? null : used.root;
    const through = is<Projection<Use>>(kind) && is<ThroughLoan>(kind.part);
    const borrowed =
        loan || through || (is<BindingRef>(root) && !localMode(page.layout, page.body.binding(root)).owned());
    if (
        is<CopyValue>(use.access) &&
        (borrowed || !use.last || is<Global>(frame.tree.expressionAt(observed))) &&
        (page.body.place(use) !== null || borrowed)
    ) {
        const copy = copyUse(page, use, observed);
        if (copy !== null) {
            return frame.expression(copy);
        }
    }
    return observed;
}

// Explicit storage cleanup needs the backing even when the loan ends at its call.
function storageHome(frame: Frame, page: Source, use: Use): BindingRef | null {
    if (
        use.save !== null ||
        !is<Lend>(use.access) ||
        !is<Immediate>(use.activation) ||
        use.convert !== null ||
        is<Read | Projection<Use>>(page.body.expression(use.expression).kind)
    ) {
        return use.save;
    }
    const backing: borrow<Location | null> = use.wholeBacking;
    if (backing === null || !is<BindingRef>(backing.root) || rowCount(backing.path) !== 0) {
        return null;
    }
    const id = backing.root;
    const slot = page.body.binding(id);
    return slot.temporary &&
        slot.type.same(page.body.expression(use.expression).type) &&
        rowAt(frame.storage, id.position).explicitEnd
        ? id
        : null;
}

function lendAtActivation(frame: mut<Frame>, page: Source, use: Use, place: ExpressionId): ExpressionId {
    const expression = page.body.expression(use.expression);
    let selectedPlace = place;
    const saved = storageHome(frame, page, use);
    if (saved !== null && page.body.binding(saved).mode.owned()) {
        return selectedPlace;
    }
    if (!is<Immediate>(use.activation)) {
        return selectedPlace;
    }
    const scalar =
        use.mode.read() && !page.layout.pointer(expression.type, use.mode) && page.layout.bitwise(expression.type);
    if (readAddress(frame, page, use, selectedPlace)) {
        if (scalar) {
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

// A native consumer takes the saved value directly. The staging slot can
// still be occupied on a back edge. Its selected replacement owns the
// guard snapshot, any displaced ends and completion of the installation.
function handoff(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    const event = eventAt(page.body, use.handoff);
    if (!event.reachable) {
        return;
    }
    const key = outcomesAt(page.body, event, frame.context).replacement;
    if (key === null) {
        return proceed(frame, page, use.handoff);
    }
    let delivery = new Prepared(value, value, 0, null);
    delivery.installed = true;
    if (!splitSignal(frame, page, event, signalReplacement, delivery)) {
        entryBlock(frame, page, key, delivery);
        handled(frame, page, event, signalReplacement, writtenSignal);
    }
}

export function finishUse(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    child: ExpressionId | null,
    owner: Point | null,
): ExpressionId | null {
    const source = page.body.expression(use.expression);
    if (
        child === null ||
        !source.reachable ||
        !eventAt(page.body, use.observe).reachable ||
        page.program.types.kind(source.type).same(kindNever)
    ) {
        return child;
    }
    const value = observe(frame, page, use, child);
    reachPlace(frame, page, use, value);
    const temporary = storageHome(frame, page, use);
    const conversion = use.convert;
    const separate =
        (owner === null || !samePoint(owner, use.handoff)) &&
        !samePoint(use.observe, use.handoff) &&
        (conversion === null || !samePoint(conversion, use.handoff));
    // A deferred loan selects its place here. Its saved selectors have
    // already run. Acquiring the address waits until the call handoff.
    if (
        temporary !== null &&
        is<Lend>(use.access) &&
        !is<Immediate>(use.activation) &&
        (projectionPlace(page, use) !== null || is<Read | Projection<Use>>(source.kind))
    ) {
        const home = frame.name(temporary);
        frame.tree.substitute(home, value);
        if (conversion !== null) {
            proceed(frame, page, conversion);
        }
        if (separate) {
            handoff(frame, page, use, value);
        }
        return value;
    }
    let actual = value;
    if (temporary !== null) {
        const binding = page.body.binding(temporary);
        if (!binding.mode.mutable() && page.program.types.kind(binding.type).same(kindUnion)) {
            const loan = storedView(frame, page, use);
            const read = binding.mode.read();
            if (read && frame.wholeInputs.lookup(use.expression.position, 0) !== null) {
                actual = wholeArgument(frame, page, use, value, binding.type);
            } else if (!source.type.same(binding.type) || loan !== read) {
                const input = new ArmSource(source.type, value, loan, false);
                actual = convertUnion(frame, page, input, binding.type, read);
            }
        } else if (absence(page.program, source.type) && is<Call<Use, Invocation>>(source.kind)) {
            // A null-valued call returns Option<Infallible>. Keep its effects at
            // observation and let the consumer supply the native type of None.
            frame.statement(new Evaluate(value));
            actual = frame.expression(new Optional(null));
        }
    }
    let delivered = actual;
    const lentArm = temporary !== null && frame.lentArm(temporary);
    const lends = lentArm || (is<Lend>(use.access) && is<Immediate>(use.activation));
    if (temporary !== null) {
        const saved = page.body.binding(temporary);
        if (is<CopyValue | MoveValue>(use.access) && page.layout.pointer(saved.type, saved.mode)) {
            // The call borrows this snapshot only after the remaining arguments have run.
            const name = frame.name(temporary);
            frame.tree.markSnapshot(name);
        }
        const saveOwner =
            lends &&
            saved.mode.owned() &&
            (lentArm || saved.storage.conditional) &&
            (page.layout.pointer(saved.type, use.mode) ||
                (use.mode.read() && page.program.types.kind(saved.type).same(kindUnion)));
        if (saveOwner) {
            frame.saveOwner(page, temporary, actual);
            delivered = ownerValue(frame, temporary, false, use.mode.mutable());
        } else if (atDestination(frame, actual)) {
            const name = frame.name(temporary);
            frame.tree.substitute(name, actual);
        } else {
            delivered = save(frame, page, temporary, actual);
        }
    }
    if (conversion !== null) {
        if (temporary === null) {
            delivered = afterValue(frame, page, delivered, conversion);
        } else {
            proceed(frame, page, conversion);
        }
    }
    if (temporary !== null && lends) {
        const home = page.body.binding(temporary);
        if (home.mode.owned() && page.layout.pointer(home.type, use.mode)) {
            if (use.mode.mutable()) {
                const name = frame.name(temporary);
                frame.tree.markWrite(name);
            }
            delivered = borrowPlace(frame, page, use, delivered, true);
        }
    }
    if (separate) {
        if (temporary === null) {
            return afterValue(frame, page, delivered, use.handoff);
        }
        handoff(frame, page, use, delivered);
    }
    return delivered;
}

// A declared background choice belongs to the use's handoff. Its ordinary
// End already sits in the selected cleanup of that use.
export function startValue(
    frame: mut<Frame>,
    page: Source,
    node: Start<Use>,
    child: ExpressionId | null,
): ExpressionId | null {
    const joined = node.background && disposalAt(frame, page, node.task);
    const value = finishUse(frame, page, node.task, child, null);
    if (value === null || joined) {
        return null;
    }
    return node.background ? frame.expression(new Launch(value, 0, new DetachTask(), null, false)) : value;
}

function disposalAt(frame: mut<Frame>, page: Source, use: Use): boolean {
    const definition = page.layout.families.written.at(page.body.id);
    const own = definition.own;
    if (own === null) {
        return false;
    }
    const table: borrow<Requirements> = page.layout.families.requirements;
    const uses = table.declared().here(own, new Site(definition.path, use.handoff));
    for (let i: uint32 = 0; i < uses.count(); i += 1) {
        const id = uses.at(i);
        const fact: borrow<Fact> = table.need(id).fact;
        if (is<Choice>(fact) && fact.disposal) {
            const saved = use.save;
            if (saved === null) {
                throw new Error("A conditional disposal must own the completed result");
            }
            // Even a native drop must run at this handoff. Keeping the
            // temporary until the Rust scope ends would move the effect.
            frame.disposals.insert(saved.position, 0, id.position);
            return true;
        }
    }
    return false;
}
