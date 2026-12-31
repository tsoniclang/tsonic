import { Id } from "@base/identity/id";
import { Call, Field as Member, Projection, Read } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { MachineTarget, projection } from "@core/operations/machine";
import type { ModuleConstantKey } from "@core/storage/key";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Callable, ConstructorBody } from "@program/targets/control/bodies";
import type { Invocation } from "@program/targets/control/bodies";
import { ArmPath, Deref, FieldPath, Lend, SavedIndex } from "@program/targets/control/events";
import type { Location, Suspension, Use } from "@program/targets/control/events";
import { kindArray, kindCallable, kindInterface, kindList, kindUnion } from "@types/domains/domains";
import { readPassing } from "@types/rows/type-rows";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Forms } from "../types/typing.js";
import { ArmSource, common, patternPath, selectArm } from "../values/arm.js";
import { constant } from "../values/constant.js";
import { fieldPlace } from "../values/storage.js";
import { resultPassing } from "../../layout/loan.js";
import { fieldPath } from "../../layout/packed.js";
import { absence } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import type { Binding } from "../../tree/binding.js";
import {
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
    TailValue,
    Variable,
    Vector,
} from "../../tree/expression.js";
import { Evaluate, Hold, Store } from "../../tree/statement.js";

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
    if (
        take &&
        is<BindingRef>(root) &&
        rowAt(frame.storage, root.position).guardedLoan &&
        frame.separated.enclosing(slot)
    ) {
        // A call to Option::take cannot tell Rust the old reference is gone.
        const previous = frame.fresh();
        frame.begin();
        frame.statement(new Hold(previous, home));
        const vacant = frame.expression(new Optional(null));
        frame.statement(new Store(home, vacant));
        const prefix = frame.end();
        const value = frame.tree.read(previous);
        const owner = frame.expression(new Method(value, "unwrap"));
        return frame.expression(new TailValue(prefix, owner));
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
                    result = ownerValue(frame, home, false, write);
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

// Keep the observation of the source when the implicit copy itself has no consumer.
export function discard(frame: mut<Frame>, value: ExpressionId): void {
    if (frame.tree.quiet(value)) {
        return;
    }
    const row = frame.tree.expressionAt(value);
    let observed = value;
    if (is<Cloned>(row)) {
        const place = row.value;
        observed = frame.expression(new Address(place, false, true));
    }
    frame.statement(new Evaluate(observed));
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
