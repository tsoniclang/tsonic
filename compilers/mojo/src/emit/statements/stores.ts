import { fieldOrigins } from "../frame/origins.js";
import { declaredAt } from "../expressions/declared.js";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { type ExpressionKind, Read } from "@core/bodies/expressions";
import { Store } from "@core/bodies/statements";
import type { Destructure, Update } from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { is, Error } from "@platform/core";
import type { uint32, borrow, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { signalReplacement, writtenSignal, ConstructorBody } from "@program/targets/control/bodies";
import type { Form, Invocation } from "@program/targets/control/bodies";
import type { InstallValue } from "@program/targets/control/cleanup";
import { Deref, FieldPath, Guard } from "@program/targets/control/events";
import type { Suspension, Use, Location } from "@program/targets/control/events";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall, runtimeCall3, runtimeCall2 } from "../adapters/apply.js";
import { viewed } from "../adapters/view.js";
import { entryBlock, complete, assignPlace, immediateInstall } from "../cleanup/entries.js";
import { inGroup, Installation } from "../cleanup/route.js";
import { required } from "../expressions/expression.js";
import { readInput, deliveredType, projectField, settle } from "../expressions/places.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, integer, invoke1, named as namedInput, list, method0, method1 } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { ActiveRow } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import { type Held, heldChange, heldOf, heldValue, holding, rebound } from "../frame/held.js";
import { handled } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { followed, movable, movedOut } from "../slots/moved.js";
import { leaveParts, ownedParts } from "../slots/parts.js";
import { partHome } from "../slots/split.js";
import { carriedInput, storedAccess, storedContent, storedView } from "../types/carried.js";
import { changesLoans, readsLoans } from "../types/typing.js";
import { grant } from "../expressions/origins.js";
import { loanForm, loanValue } from "../../layout/loan.js";
import { AbsentLiteral } from "../../tree/literal.js";
import { originChange, originRead } from "../../tree/type.js";
import { intrinsicPointer, intrinsicRebind, intrinsicRebindVar } from "../../tree/intrinsic.js";
import { maybeValue } from "../values/arm.js";
import { typedInput } from "../values/union.js";
import { fieldAt, ownStruct } from "../../layout/class.js";
import { openField } from "../../layout/generic.js";
import { onlyArm } from "../../layout/union.js";
import { plainType } from "../../layout/shape.js";
import {
    runtimeSkippedof,
    runtimeSkippedfrom,
    runtimeTakeelement,
    runtimeTakefrom,
    runtimeSpentlist,
    runtimeForget,
    runtimeTailof,
    runtimeSecondpart,
    runtimeFillplace,
} from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import { Subscript } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { operatorLess } from "../../tree/operator.js";
import { If, Evaluate } from "../../tree/statement.js";

export function replace(
    reading: Reading,
    frame: mut<Frame>,
    node: Store<Use> | Update<Use>,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    const count = rowCount(frame.nativeRoutes);
    if (count === 0) {
        return replaceAt(reading, frame, node, place, value);
    }
    const at = is<Store<Use>>(node) ? node.replace : node.replace;
    const event = eventAt(reading.body, at);
    const groups = reading.cleanup.nativeGroups(event);
    if (rowCount(groups) < 2) {
        return replaceAt(reading, frame, node, place, value);
    }
    const selector = rowAt(frame.nativeRoutes, count - 1).selector;
    const outer = frame.context;
    let rest: Block | null = null;
    for (let n = rowCount(groups); n > 0; n -= 1) {
        const group = rowAt(groups, n - 1);
        frame.context = new ActiveRow(at, group.representative);
        frame.begin();
        if (!replaceAt(reading, frame, node, place, value)) {
            const installAt = is<Store<Use>>(node) ? node.install : node.install;
            complete(reading, frame, installAt);
        }
        const branch = frame.end();
        frame.context = outer;
        if (rest === null) {
            rest = branch;
        } else {
            const test = inGroup(frame, event, group, selector);
            const choice = new If(test, branch, rest);
            if (n === 1) {
                frame.statement(choice);
            } else {
                frame.begin();
                frame.statement(choice);
                rest = frame.end();
            }
        }
    }
    return true;
}

// Whether Mojo sees the place without a value: a variable of this function, or a field of the object that a constructor makes.
function freshPlace(reading: Reading, place: Location | null, written: boolean): boolean {
    if (place === null) {
        return false;
    }
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return false;
    }
    if (rowCount(place.path) === 0) {
        return reading.body.binding(root).mode.owned();
    }
    const form: borrow<Form> = reading.body.form;
    return !written && is<ConstructorBody>(form) && form.receiver.position === root.position;
}

// The old value has nothing to end, unless the cleanup of the store writes that end.
function unseenVacancy(reading: Reading, frame: Frame, node: Store<Use> | Update<Use>, place: ExpressionId): boolean {
    const written = is<Store<Use>>(node) ? node.place.expression : node.place.expression;
    const type = reading.body.expression(written).type;
    const root: borrow<Location | null> = is<Store<Use>>(node)
        ? reading.body.place(node.place)
        : reading.body.place(node.place);
    const installed = eventAt(reading.body, is<Store<Use>>(node) ? node.install : node.install);
    return (
        !movable(frame.link.tree, place) &&
        !freshPlace(reading, root, installed.priorWrite) &&
        frame.packed(place) === null &&
        frame.link.layout.releasing.requiresPlan(type)
    );
}

function replaceAt(
    reading: Reading,
    frame: mut<Frame>,
    node: Store<Use> | Update<Use>,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    const at = is<Store<Use>>(node) ? node.replace : node.replace;
    const event = eventAt(reading.body, at);
    const entry = outcomesAt(event, frame.contextAt(event)).replacement;
    if (entry !== null) {
        const work: borrow<InstallValue | null> = rowAt(reading.cleanup.entries, entry.position).install;
        let given = value;

        let optional: TypeId | null = null;
        let pointer: uint32 | null = null;
        if (work !== null) {
            const root = work.destination.root;
            if (
                is<BindingRef>(root) &&
                rowCount(work.destination.path) === 1 &&
                is<Deref>(rowAt(work.destination.path, 0))
            ) {
                pointer = root.position;
            }
            const at = is<Store<Use>>(node) ? node.place.expression : node.place.expression;
            const target = reading.body.expression(at).type;
            const owned = is<Store<Use>>(node) ? node.value.mode.owned() : true;
            const occupied = work.occupied;
            if (
                owned &&
                (is<Guard>(occupied) || occupied) &&
                onlyArm(reading.program, target) !== null &&
                frame.link.layout.releasing.requiresPlan(target) &&
                frame.packed(place) === null
            ) {
                optional = target;
            }
            const input = work.source;
            if (input === null) {
                if (
                    optional !== null ||
                    !immediateInstall(reading, rowAt(reading.cleanup.entries, entry.position), false)
                ) {
                    const named = frame.temporary(value, false);
                    given = owned ? movedOut(frame.link, target, named) : named;
                }
            } else if (is<BindingRef>(input)) {
                const type = reading.body.binding(input).type;
                const saved = is<Store<Use>>(node) ? node.value.save : null;
                const staged =
                    saved !== null &&
                    input.position === saved.position &&
                    frame.kept(input) &&
                    type.same(target) &&
                    owned;
                if (!staged && reading.body.binding(input).mode.owned()) {
                    const named = followed(frame.link.tree, value);
                    const planned = frame.link.layout.releasing.has(type);
                    const incoming = named || !planned ? value : frame.temporary(value, false);
                    given = named || planned ? movedOut(frame.link, type, incoming) : incoming;
                }
            }
        }
        const vacant = work !== null && unseenVacancy(reading, frame, node, place);
        const installation = new Installation(place, given, pointer, vacant, optional);
        entryBlock(reading, frame, entry, installation, null);
        handled(reading, frame, event, signalReplacement, writtenSignal);
        return true;
    }
    if (is<Store<Use>>(node) && node.previous === null && node.condition === null) {
        const target = reading.body.expression(node.place.expression);
        const direct: borrow<Location | null> = reading.body.place(node.place);
        if (is<Read>(target.kind) && (direct === null || rowCount(direct.path) === 0)) {
            const root = target.kind.root;
            if (is<BindingRef>(root) && frame.kept(root)) {
                const binding = reading.body.binding(root);
                if (binding.mode.owned()) {
                    const home = frame.home(root);
                    const fill = method1(frame.link.tree, home, "fill", value);
                    frame.statement(new Evaluate(fill, true));
                    return false;
                }
            }
        }
    }
    const part = partHome(
        frame,
        is<Store<Use>>(node) ? reading.body.place(node.place) : reading.body.place(node.place),
    );
    if (part !== null) {
        const fill = method1(frame.link.tree, part, "fill", value);
        frame.statement(new Evaluate(fill, true));
        return false;
    }
    if (unseenVacancy(reading, frame, node, place)) {
        const fill = runtimeCall2(frame.link, runtimeFillplace, place, value);
        frame.statement(new Evaluate(fill, true));
        return false;
    }
    assignPlace(frame, place, value);
    return false;
}

export function splitOwner(
    reading: Reading,
    frame: mut<Frame>,
    node: Destructure<Use>,
    owner: ExpressionId,
    skipped: BindingRef,
): void {
    const type = reading.body.expression(node.source.expression).type;
    const view = viewed(frame.link, type, owner);
    let gaps = new IdList<Expression>();
    let width: uint32 = 0;
    let rest = false;
    let open = false;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const index = integer(frame.link.tree, part.field ?? i);
        const binding = part.binding;
        if (binding === null) {
            if (!open) {
                gaps.append(index);
                open = true;
            }
        } else {
            if (open) {
                gaps.append(index);
                open = false;
            }
            const size = reading.program.types.kind(type).same(kindArray)
                ? reading.program.types.size(reading.program.types.extent(type))
                : null;
            if (!part.rest && size !== null && (part.field ?? i) < size) {
                const element = frame.link.tree.addExpression(new Subscript(view, index));
                const item = runtimeCall(frame.link, runtimeTakefrom, element);
                settle(reading, frame, binding, item);
            } else {
                const item = runtimeCall2(frame.link, part.rest ? runtimeTailof : runtimeTakeelement, view, index);
                settle(reading, frame, binding, item);
            }
        }
        if (part.rest) {
            rest = true;
        } else {
            width += 1;
        }
        complete(reading, frame, part.acquire);
    }
    const end = integer(frame.link.tree, width);
    if (open) {
        gaps.append(end);
    }
    const intervals = list(frame.link.tree, gaps);
    const remainder = rest
        ? runtimeCall2(frame.link, runtimeSkippedof, view, intervals)
        : runtimeCall3(frame.link, runtimeSkippedfrom, view, intervals, end);
    settle(reading, frame, skipped, remainder);
    const moved = movedOut(frame.link, type, owner);
    const dynamic = reading.program.types.kind(type).same(kindList);
    const empty = runtimeCall(frame.link, dynamic ? runtimeSpentlist : runtimeForget, moved);
    frame.statement(new Evaluate(empty, true));
}

export function storeInput(reading: Reading, frame: mut<Frame>, node: Store<Use>, value: ExpressionId): ExpressionId {
    const target = reading.body.expression(node.place.expression).type;
    const source = deliveredType(reading, node.value);
    const loan = !node.value.mode.owned() && !node.value.mode.mutable();
    const operand = loan ? readInput(reading, frame, node.value, value) : value;
    const given = typedInput(frame, source, target, node.value.mode.owned(), operand);
    const field = builtField(reading, reading.body.place(node.place));
    if (field !== null) {
        return storedLoan(reading, frame, node.value, field, given);
    }
    const declared = declaredAt(frame, node.place.expression);
    const held = heldOf(frame.link, declared, target, node.value.mode);
    return holding(frame.link, given, held);
}

// The field of the object that the constructor makes. Null for any other place.
function builtField(reading: Reading, place: Location | null): uint32 | null {
    const form = reading.body.form;
    if (place === null || !is<ConstructorBody>(form) || rowCount(place.path) !== 1) {
        return null;
    }
    const root = place.root;
    const step = rowAt(place.path, 0);
    return is<BindingRef>(root) && root.position === form.receiver.position && is<FieldPath>(step) ? step.index : null;
}

// Whether the value is an input that has the origins of the object already.
function storedExactly(reading: Reading, frame: Frame, use: Use, type: TypeId, held: Held): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (!is<Read>(kind) || !is<BindingRef>(kind.root)) {
        return false;
    }
    const inferred = readsLoans(frame.link, type);
    if (carriedInput(frame.link, reading.body, kind.root)) {
        return held.same(heldValue) || !inferred;
    }
    if (storedView(frame.link, reading.body, kind.root)) {
        return true;
    }
    // The loan of the input has the origin of the object, and not the loans inside the input.
    const change = storedAccess(frame.link, reading.body, kind.root);
    return change !== null && !inferred && !(held.same(heldValue) && changesLoans(frame.link, type));
}

// The field has the origins of the object. Every other loan has its own.
function storedLoan(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    position: uint32,
    given: ExpressionId,
): ExpressionId {
    const form = reading.body.form;
    if (!is<ConstructorBody>(form)) {
        throw new Error("A stored field without its constructor");
    }
    const built = reading.body.binding(form.receiver).type;
    const type = fieldAt(reading.program, built, position).type;
    const declared = openField(reading.program, frame.link.names.families.source, built, position);
    const held = heldOf(frame.link, declared, type, use.mode);
    const nested = readsLoans(frame.link, type) || changesLoans(frame.link, type);
    if (
        held.same(heldChange) &&
        !frame.link.inDevice() &&
        storedExactly(reading, frame, use, type, held) &&
        !frame.link.joinsChanges()
    ) {
        const pointer = frame.link.tree.addExpression(intrinsicPointer);
        const address = namedInput(frame.link.tree, "to", given);
        return invoke1(frame.link.tree, pointer, address);
    }
    const value = holding(frame.link, given, held);
    if (
        frame.link.inDevice() ||
        (!nested && (use.mode.owned() || loanForm(reading.program, type, use.mode.mutable()).same(loanValue))) ||
        is<AbsentLiteral>(frame.link.tree.expressions.at(given)) ||
        ((!nested || !frame.link.joinsChanges()) && storedExactly(reading, frame, use, type, held))
    ) {
        return value;
    }
    if (!nested && !held.same(heldValue)) {
        const plain = frame.link.plain(held.same(heldChange) ? originChange : originRead);
        const origin = fieldOrigins(frame.link, built, position, plain);
        return grant(frame.link, origin, given, held);
    }
    const stored = storedContent(frame.link, declared, type, use.mode);
    const exact = fieldOrigins(frame.link, built, position, stored);
    return rebound(frame.link, use.mode.owned() ? intrinsicRebindVar : intrinsicRebind, exact, value);
}

// The source keeps a part that is not moved out of it, so an owned name gets a copy.
function copiedPart(frame: mut<Frame>, type: TypeId, value: ExpressionId): ExpressionId {
    const program: borrow<Program> = frame.link.program;
    return frame.packed(value) !== null || plainType(program, type) || !program.implicit(type)
        ? value
        : method0(frame.link.tree, value, "copy");
}

// const { handle, count } = move(row);
function bindOwnedParts(reading: Reading, frame: mut<Frame>, node: Destructure<Use>, object: ExpressionId): void {
    const type = reading.body.expression(node.source.expression).type;
    const values = ownedParts(frame, type, object);
    let unnamed = zeros(values.count());
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        unnamed.replace(i, 1);
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const binding = part.binding;
        const field = part.field ?? i;
        if (binding !== null) {
            unnamed.replace(field, 0);
            settle(reading, frame, binding, values.at(field));
        }
        complete(reading, frame, part.acquire);
    }
    // Mojo ends a field without a name as soon as it is dropped. A planned release has its own name in the checked program.
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const field = fieldAt(reading.program, type, i);
        if (unnamed.at(i) !== 0 && field.content.owned()) {
            if (frame.link.layout.releasing.requiresPlan(field.type)) {
                throw new Error("A field with a planned release has no owner");
            }
            frame.statement(new Evaluate(values.at(i), false));
        }
    }
    leaveParts(frame, type, object);
}

export function bindParts(reading: Reading, frame: mut<Frame>, node: Destructure<Use>, base: ExpressionId): void {
    const type = reading.body.expression(node.source.expression).type;
    if (node.source.mode.owned() && node.count === null && ownStruct(reading.program, type)) {
        bindOwnedParts(reading, frame, node, base);
        return;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const key: borrow<Use | null> = part.selector;
        const field = part.field;
        const position = field ?? i;
        const index = key === null ? integer(frame.link.tree, position) : required(reading, frame, key);
        const binding = part.binding;
        if (binding !== null) {
            let item = base;
            if (part.rest) {
                const view = viewed(frame.link, type, base);
                const target = reading.body.binding(binding);
                item = runtimeCall2(frame.link, target.mode.owned() ? runtimeTailof : runtimeSecondpart, view, index);
            } else if (field !== null) {
                item = projectField(frame, type, field, base);
            } else {
                item = frame.link.tree.addExpression(new Subscript(base, index));
            }
            if (!part.rest && reading.body.binding(binding).mode.owned()) {
                const kind = reading.program.types.kind(type);
                const element = field === null || kind.same(kindArray) || kind.same(kindList);
                item = copiedPart(
                    frame,
                    element ? reading.program.types.argument(type, 0) : fieldAt(reading.program, type, position).type,
                    item,
                );
            }
            const count = node.count;
            if (count !== null && !part.rest) {
                const size = frame.local(count);
                const there = binary(frame.link.tree, operatorLess, index, size);
                const element = reading.program.types.argument(type, 0);
                const target = reading.body.binding(binding).type;
                item = maybeValue(frame, element, target, there, item);
            }
            settle(reading, frame, binding, item);
        }
        complete(reading, frame, part.acquire);
    }
}
