import { type Destructure, Store, type Update } from "@core/bodies/statements";
import { IdList } from "@base/identity/list";
import { Subscript, type Expression } from "../../tree/expression.js";
import { viewed } from "../adapters/view.js";
import { Read } from "@core/bodies/expressions";
import { required } from "../expressions/expression.js";
import { maybeValue } from "../values/arm.js";
import { operatorLess } from "../../tree/operator.js";
import { readInput, deliveredType, projectField, settle } from "../expressions/places.js";
import { typedInput } from "../values/union.js";
import { ending } from "../releases/ending.js";
import { kindArray, kindList } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, ownStruct } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { updatePart } from "../values/packed.js";
import { binary, integer, list, method0, method1, invoke1, typeValue, type ExpressionId } from "../frame/expression.js";
import { runtimeCall, runtimeCall3, runtimeCall2 } from "../adapters/apply.js";
import {
    runtimeSkippedof,
    runtimeSkippedfrom,
    runtimeTakeelement,
    runtimeSpentlist,
    runtimeForget,
    runtimeTailof,
    runtimeSecondpart,
    runtimeExchangeplace,
    runtimeFillplace,
} from "../../runtime/catalog.js";
import { handled } from "../frame/signals.js";
import { type Form, signalReplacement, writtenSignal, ConstructorBody } from "@program/targets/control/bodies";
import { If, Evaluate, Assign } from "../../tree/statement.js";
import type { Block } from "../../tree/block.js";
import { inGroup } from "../values/guard.js";
import { ActiveRow, type Frame, heldAs, holding } from "../frame/frame.js";
import { type Use, type Location, Deref } from "@program/targets/control/events";
import { type ImplicitlyCopyable, type uint32, is, type borrow, Error, type mut } from "@platform/core";
import { followed, movedOut } from "../slots/moved.js";
import { leaveParts, ownedParts } from "../slots/parts.js";
import { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import type { Reading } from "../frame/source.js";
import { entryBlock } from "../cleanup/entries.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { complete } from "./exits.js";
import { type Work, type Entry, type InstallValue, StepRef, Guarded, Install } from "@program/targets/control/cleanup";
import { zeros } from "@base/identity/uint32-vector";

export class Installation implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly value: ExpressionId;
    readonly pointer: uint32 | null;
    // Nothing is in the place, and Mojo does not see that. An assignment would end a value.
    readonly empty: boolean;
    // The type of an old value that no step of the plan has ended.
    readonly old: TypeId | null;
    constructor(place: ExpressionId, value: ExpressionId, pointer: uint32 | null, empty: boolean, old: TypeId | null) {
        this.place = place;
        this.value = value;
        this.pointer = pointer;
        this.empty = empty;
        this.old = old;
    }
}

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
    const root: borrow<Location | null> = is<Store<Use>>(node) ? node.place.place : node.place.place;
    const installed = eventAt(reading.body, is<Store<Use>>(node) ? node.install : node.install);
    return (
        !freshPlace(reading, root, installed.priorWrite) &&
        frame.packed(place) === null &&
        frame.link.layout.releasing.requiresPlan(type)
    );
}

// The plan names no end for the old value of a place behind a loan when nobody can observe it. The place is occupied all the
// same, because nothing leaves it through a loan, and Mojo does not end such a value by itself.
function keepsOld(reading: Reading, frame: Frame, node: Store<Use> | Update<Use>, place: ExpressionId): boolean {
    const written = is<Store<Use>>(node) ? node.place.expression : node.place.expression;
    const selected: borrow<Location | null> = is<Store<Use>>(node) ? node.place.place : node.place.place;
    if (selected === null || !is<BindingRef>(selected.root) || frame.packed(place) !== null) {
        return false;
    }
    let behind = !reading.body.binding(selected.root).mode.owned();
    for (let i: uint32 = 0; i < rowCount(selected.path) && !behind; i += 1) {
        behind = is<Deref>(rowAt(selected.path, i));
    }
    return behind && frame.link.layout.releasing.requiresPlan(reading.body.expression(written).type);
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
            const input = work.source;
            if (input === null) {
                if (!immediateInstall(reading, rowAt(reading.cleanup.entries, entry.position))) {
                    const named = frame.temporary(value, false);
                    const at = is<Store<Use>>(node) ? node.place.expression : node.place.expression;
                    const target = reading.body.expression(at).type;
                    const owned = is<Store<Use>>(node) ? node.value.mode.owned() : true;
                    given = owned ? movedOut(frame.link, target, named) : named;
                }
            } else if (is<BindingRef>(input)) {
                const type = reading.body.binding(input).type;
                if (reading.body.binding(input).mode.owned()) {
                    const named = followed(frame.link.tree, value);
                    const planned = frame.link.layout.releasing.has(type);
                    const incoming = named || !planned ? value : frame.temporary(value, false);
                    given = named || planned ? movedOut(frame.link, type, incoming) : incoming;
                }
            }
        }
        const first = work !== null && immediateInstall(reading, rowAt(reading.cleanup.entries, entry.position));
        const ends = first && keepsOld(reading, frame, node, place);
        const vacant = !ends && work !== null && unseenVacancy(reading, frame, node, place);
        const written = is<Store<Use>>(node) ? node.place.expression : node.place.expression;
        const old = ends ? reading.body.expression(written).type : null;
        const installation = new Installation(place, given, pointer, vacant, old);
        entryBlock(reading, frame, entry, installation, null);
        handled(reading, frame, event, signalReplacement, writtenSignal);
        return true;
    }
    if (is<Store<Use>>(node) && node.previous === null && node.condition === null) {
        const target = reading.body.expression(node.place.expression);
        const direct: borrow<Location | null> = node.place.place;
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
    if (keepsOld(reading, frame, node, place)) {
        const written = is<Store<Use>>(node) ? node.place.expression : node.place.expression;
        const old = runtimeCall2(frame.link, runtimeExchangeplace, place, value);
        const end = ending(frame.link, reading.body.expression(written).type, old, frame.loop);
        frame.statement(end);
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

export function install(
    reading: Reading,
    frame: mut<Frame>,
    work: InstallValue,
    installation: Installation | null,
): void {
    if (installation === null) {
        throw new Error("Install outside its selected replacement");
    }
    const target = installation.place;
    const given = installation.value;
    const outgoing = installation.old;
    const root = work.destination.root;
    if (
        is<BindingRef>(root) &&
        rowCount(work.destination.path) === 0 &&
        frame.kept(root) &&
        reading.body.binding(root).mode.owned()
    ) {
        const home = frame.home(root);
        const fill = method1(frame.link.tree, home, "fill", given);
        frame.statement(new Evaluate(fill, true));
    } else if (outgoing !== null) {
        const old = runtimeCall2(frame.link, runtimeExchangeplace, target, given);
        const end = ending(frame.link, outgoing, old, frame.loop);
        frame.statement(end);
    } else if (installation.empty) {
        const fill = runtimeCall2(frame.link, runtimeFillplace, target, given);
        frame.statement(new Evaluate(fill, true));
    } else {
        assignPlace(frame, target, given);
    }
    complete(reading, frame, work.at);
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
            const item = runtimeCall2(frame.link, part.rest ? runtimeTailof : runtimeTakeelement, view, index);
            settle(reading, frame, binding, item);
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

function immediateInstall(reading: Reading, entry: Entry): boolean {
    const start = entry.start;
    if (!is<StepRef>(start) || rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0) {
        return false;
    }
    const step = rowAt(rowAt(reading.cleanup.generals, start.plan.position).steps, start.position);
    if (is<Guarded>(step) || rowCount(step.before) !== 0 || step.failure !== null) {
        return false;
    }
    const work: borrow<Work> = step.work;
    return is<Install>(work) && work.entry.position === entry.key.position;
}

export function storeInput(reading: Reading, frame: mut<Frame>, node: Store<Use>, value: ExpressionId): ExpressionId {
    const target = reading.body.expression(node.place.expression).type;
    const source = deliveredType(reading, node.value);
    const loan = !node.value.mode.owned() && !node.value.mode.mutable();
    const operand = loan ? readInput(reading, frame, node.value, value) : value;
    const given = typedInput(frame, source, target, node.value.mode.owned(), operand);
    const held = heldAs(frame.link, target, node.value.mode);
    return holding(frame.link, given, held);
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

function assignPlace(frame: mut<Frame>, place: ExpressionId, value: ExpressionId): void {
    const path = frame.packed(place);
    if (path === null) {
        frame.statement(new Assign(place, value));
        return;
    }
    const whole = path.whole;
    if (whole !== null) {
        const wrapper = typeValue(frame.link.tree, whole);
        const packed = invoke1(frame.link.tree, wrapper, value);
        frame.statement(new Assign(path.root, packed));
    } else {
        const put = updatePart(frame.link, path, path.logical, value);
        frame.statement(new Evaluate(put, true));
    }
}
