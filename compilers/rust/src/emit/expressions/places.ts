import { TextSlice } from "../../tree/choices.js";
import { Id } from "@base/identity/id";
import { Call, Field as Member, Projection, Read } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { MachineTarget, projection } from "@core/operations/machine";
import type { ModuleConstantKey } from "@core/storage/key";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { type PublishedExpression, ConstructorBody } from "@program/targets/control/bodies";
import type { Invocation, Target as SharedTarget } from "@program/targets/control/bodies";
import { ArmPath, Deref, FieldPath, Lend, SavedIndex } from "@program/targets/control/events";
import type { Component, Location, Use } from "@program/targets/control/events";
import { kindArray, kindCallable, kindInterface, kindList, kindString, kindUnion } from "@types/domains/domains";
import { readPassing } from "@types/rows/type-rows";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { type Source, sourceSignature } from "../frame/source.js";
import { Forms } from "../types/typing.js";
import { ArmSource, common, patternPath, selectArm } from "../values/arm.js";
import { constantInput } from "../types/evaluations.js";
import { converts, fieldPlace } from "../values/storage.js";
import { resultPassing } from "../../layout/loan.js";
import { fieldPath } from "../../layout/packed.js";
import { absence } from "../../layout/union.js";
import type { Binding } from "../../tree/binding.js";
import {
    Adapt,
    Address,
    Cloned,
    Element,
    Filled,
    Global,
    IfValue,
    Load,
    Method,
    FunctionValue as NativeFunction,
    Optional,
    Part,
    TextValue,
    Variable,
    Vector,
} from "../../tree/expression.js";
import { Evaluate, Hold } from "../../tree/statement.js";

export function receiverField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    index: uint32,
    write: boolean,
): ExpressionId {
    const type = page.bindingStorage(receiver);
    const name = fieldPath(page.program, page.layout.fields, type, index);
    const owner = frame.name(receiver);
    const part = frame.part(page, receiver, index);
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

export function ownerValue(
    frame: mut<Frame>,
    root: BindingRef | Id<Binding>,
    take: boolean,
    write: boolean,
): ExpressionId {
    const slot = is<BindingRef>(root) ? frame.name(root) : root;
    const home = frame.tree.receiverUse(slot, take, write);
    const optional = is<BindingRef>(root) ? frame.optionalSlot(root) : frame.tree.bindings.at(root).manual;
    if (!optional) {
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
    const path = page.layout.constants.path(key.position);
    frame.tree.usage.name(path);
    const value = frame.expression(new Global(path, page.layout.lazyConstants.at(key.position) !== 0));
    if (page.program.types.kind(page.program.constant(key).type).same(kindString)) {
        frame.tree.referenceResult(value);
    }
    return value;
}

// A named constant stays its own pattern. Text has no constant that a pattern could name.
export function namedConstant(frame: mut<Frame>, page: Source, key: Use): ExpressionId | null {
    const source = page.body.expression(key.expression);
    const kind: borrow<PublishedExpression> = source.kind;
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
    let type = is<BindingRef>(root) ? page.bindingStorage(root) : page.program.constant(root).type;
    let written = is<BindingRef>(root) ? page.body.binding(root).type : type;
    const forms = new Forms(page.program, page.layout);
    let result = value;
    let fieldReference = false;
    const form = page.body.form;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        const parent = written;
        written = componentType(part);
        const previousReference = fieldReference;
        fieldReference = false;
        if (is<FieldPath>(part)) {
            let next = part.type;
            const fields = page.program.fieldsOf(type);
            if (fields !== null) {
                const member = page.program.field(page.program.at(fields, part.index));
                fieldReference = member.content.mutable();
                next = member.type;
            }
            if (i === 0 && is<BindingRef>(root)) {
                if (is<ConstructorBody>(form) && form.receiver.position === root.position) {
                    result = receiverField(frame, page, root, part.index, write);
                    type = next;
                    continue;
                }
                const home = frame.separated.find(root.position, part.index) ?? frame.existingPart(root, part.index);
                if (home !== null) {
                    result = ownerValue(frame, home, false, write);
                    type = next;
                    continue;
                }
            }
            result = fieldPlace(frame.tree, forms, result, type, part.index);
            type = next;
            continue;
        } else if (is<SavedIndex>(part)) {
            const key = part.index;
            const index = is<BindingRef>(key) ? frame.local(key) : constantInput(frame.tree, page, key);
            if (index === null) {
                throw new Error("Missing Rust array selector");
            }
            const fixed = page.program.types.kind(type).same(kindArray);
            result = indexedPlace(frame, result, index, fixed);
            type =
                fixed || page.program.types.kind(type).same(kindList)
                    ? page.program.types.argument(type, 0)
                    : part.type;
            continue;
        } else if (is<Deref>(part)) {
            if (i === 0 && is<BindingRef>(root) && page.layout.valueBinding(page.body.number, root.position)) {
                continue;
            }
            if (previousReference || frame.tree.isReference(result) || page.layout.pointer(type, readPassing)) {
                if (previousReference && !converts(frame.tree, result)) {
                    // The field is the reference itself, so a call lends it again without an address.
                    frame.tree.referenceResult(result);
                }
                result = frame.expression(new Load(result, true));
            }
            // A loan changes access to a place, never the storage of the referent.
            continue;
        } else {
            if (write && is<ArmPath>(part) && absence(page.program, part.type)) {
                return result;
            }
            const owner = new ArmSource(type, result, false, write);
            const member = is<ArmPath>(part) ? page.armImage(type, parent, part.type) : part.type;
            const arm = is<ArmPath>(part)
                ? selectArm(frame.tree, forms, owner, member)
                : common(frame.tree, forms, owner, part);
            if (arm === null) {
                throw new Error("Missing Rust projection");
            }
            result = arm;
            type = member;
        }
    }
    return result;
}

export function componentType(part: Component): TypeId {
    return is<FieldPath>(part)
        ? part.type
        : is<SavedIndex>(part)
          ? part.type
          : is<Deref>(part)
            ? part.type
            : is<ArmPath>(part)
              ? part.type
              : part.type;
}

export function projectionPlace(page: Source, use: Use): borrow<Location | null, page | use> {
    if (page.body.place(use) !== null || !is<Lend>(use.access) || rowCount(use.support) !== 1) {
        return page.body.place(use);
    }
    const kind: borrow<PublishedExpression> = page.body.expression(use.expression).kind;
    if (!is<Projection<Use>>(kind)) {
        return page.body.place(use);
    }
    const right = rowAt(use.support, 0);
    if (rowCount(right.part) !== 0 || !right.reborrow || (use.mode.mutable() && !right.rights.mutable())) {
        return page.body.place(use);
    }
    return right.backing;
}

export function placeReference(frame: mut<Frame>, place: ExpressionId, write: boolean): ExpressionId {
    return frame.expression(new Address(place, write, true));
}

// Keep the observation of the source when the implicit copy itself has no consumer.
export function discard(frame: mut<Frame>, value: ExpressionId): void {
    if (frame.tree.quiet(value)) {
        return;
    }
    const row = frame.tree.expressionAt(value);
    let observed = value;
    if (is<Cloned>(row)) {
        const place = row.value;
        observed = placeReference(frame, place, false);
    }
    frame.statement(new Evaluate(observed));
}

export function literalRead(frame: mut<Frame>, value: ExpressionId): ExpressionId | null {
    const row = frame.tree.expressionAt(value);
    const text = is<Address>(row) && !row.mutable ? frame.tree.expressionAt(row.place) : row;
    if (!is<TextValue>(text)) {
        return null;
    }
    if (!text.ownedText && is<TextValue>(row)) {
        return value;
    }
    const literal = frame.expression(new TextValue(text.text, false));
    frame.tree.referenceResult(literal);
    return literal;
}

export function compared(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    value: ExpressionId,
    other: ExpressionId,
): ExpressionId {
    if (!page.program.types.kind(page.body.expression(use.expression).type).same(kindString)) {
        return value;
    }
    const literal = literalRead(frame, value);
    if (literal !== null) {
        return literal;
    }
    if (!is<TextValue>(frame.tree.expressionAt(other))) {
        return value;
    }
    return frame.expression(new Adapt(value, new TextSlice()));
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
    if (use.mode.read() && frame.wholeInputs.lookup(use.expression.position, 0) === null) {
        const literal = literalRead(frame, value);
        if (literal !== null) {
            return literal;
        }
    }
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

// A union has no pointer form. A place of it that is only read stays a place.
export function readsUnion(page: Source, use: Use): boolean {
    const type = page.body.expression(use.expression).type;
    return (
        use.mode.read() &&
        use.save === null &&
        page.body.place(use) !== null &&
        page.program.types.kind(type).same(kindUnion)
    );
}

export function readAddress(frame: Frame, page: Source, use: Use, value: ExpressionId): boolean {
    if (frame.tree.isReference(value)) {
        return true;
    }
    // Both field places and machine reads of a stored union can have
    // already followed the address. Only the pointer is a reference.
    if (is<Load>(frame.tree.expressionAt(value))) {
        return false;
    }
    const expression = page.body.expression(use.expression);
    const kind: borrow<PublishedExpression> = expression.kind;
    if (is<Projection<Use>>(kind) && is<Member>(kind.part)) {
        const base = page.body.expression(kind.base.expression).type;
        const fields = page.program.fieldsOf(base);
        if (fields === null) {
            return false;
        }
        const member = page.program.field(page.program.at(fields, kind.part.position));
        return page.layout.pointer(member.type, member.content);
    }
    if (!is<Call<Use, Invocation>>(kind)) {
        return false;
    }
    const signature = kind.target.signature;
    if (is<Id<TypeRow>>(signature)) {
        if (is<MachineTarget>(kind.target.target)) {
            return projection(kind.target.target) !== null;
        }
        const target: borrow<SharedTarget> = kind.target.target;
        return (
            sourceSignature(target) &&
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
    let type = page.bindingStorage(root);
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
    const changing = is<Variable>(source) && !binding.mode.owned() && frame.lentChange(page, source.name);
    let held = value;
    if (changing) {
        const lent = frame.tree.dereference(value);
        held = frame.expression(new Address(lent, binding.mode.mutable(), true));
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

// A bare same-home transfer has no native store. Its installation
// event is still consumed, including when it belongs to a general plan.
export function sameHome(frame: Frame, place: ExpressionId, value: ExpressionId): boolean {
    const left = frame.tree.expressionAt(place);
    const right = frame.tree.expressionAt(value);
    if (!is<Variable>(left) || !is<Variable>(right) || left.name.position !== right.name.position) {
        return false;
    }
    const binding = frame.tree.bindings.at(left.name);
    return !binding.manual && binding.capture === null && !right.take && !right.write;
}
