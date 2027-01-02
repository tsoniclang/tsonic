import { disposeValue } from "../types/evaluations.js";
import { type CleanupInput, RangeCall } from "./input.js";
import { Protected, Sequence, type StatementKind } from "@core/bodies/statements";
import {
    type Component,
    FieldPath,
    type Change,
    type ItemDelivery,
    ReturnResult,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { assembleReceiver } from "../expressions/receiver.js";
import { eventAt, returningReceiver } from "../frame/events.js";
import { Presence, Part, PendingPart } from "../../tree/expression.js";
import {
    Branch,
    Destroy,
    End as EndCall,
    type EndFailure,
    Endings,
    PassEnd,
    Remember,
    Return,
    SaveEnd,
} from "../../tree/statement.js";
import type { Block } from "../../tree/block.js";
import type { Source } from "../frame/source.js";
import { Forms } from "../types/typing.js";
import { fieldPlace } from "../values/storage.js";
import type { TypeId } from "@types/rows/type-rows";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { type End, EndOffer, EndRange, EndValue } from "@program/targets/control/cleanup";
import { BindingRef, StatementRef, samePoint } from "@core/bodies/structure";
import { componentType, location, ownerValue } from "../expressions/places.js";
import type { ExpressionId, Frame } from "../frame/frame.js";

// The end of a value with a known expression, such as the old value that an exchange has given.
export function endHeld(frame: mut<Frame>, page: Source, end: EndValue, failed: EndFailure, value: ExpressionId): void {
    const item = consumed(frame, value);
    const root = end.value.root;
    if (is<BindingRef>(root) && rowCount(end.value.path) === 0) {
        const choice = frame.disposals.lookup(root.position, 0);
        if (choice !== null && page.layout.families.disposals.transfers(choice)) {
            const call = disposeValue(frame.tree, page, choice, item);
            const failure = page.layout.families.disposals.fails(choice) ? failed : null;
            let operation = new EndCall(call, failure, false);
            operation.range = true;
            frame.statement(operation);
            return;
        }
        frame.statement(bindingStatement(page, root, item, failed));
        return;
    }
    frame.statement(endStatement(page, end.type, item, nativePlace(page, end), failed));
}

function bindingStatement(page: Source, root: BindingRef, item: ExpressionId, failed: EndFailure): Destroy | EndCall {
    const action = page.layout.families.bindingEnd(page.body, root);
    return action.fails
        ? new EndCall(item, failed, action.executor)
        : new Destroy(item, action.native || !action.needed, action.executor);
}

function nativePlace(page: Source, end: EndValue): boolean {
    const root = end.value.root;
    if (!is<BindingRef>(root)) {
        return page.layout.nativeEnd(end.type);
    }
    const path: borrow<List<Component>> = end.value.path;
    const count = rowCount(path);
    const last: borrow<Component> = rowAt(path, count - 1);
    if (is<FieldPath>(last)) {
        const owner = count === 1 ? page.bindingStorage(root) : componentType(rowAt(path, count - 2));
        return page.layout.families.nativeField(owner, last.index, end.type);
    }
    return page.layout.nativeEnd(end.type);
}

// The caller has already excluded ends with no physical work.
function endStatement(
    page: Source,
    type: TypeId,
    value: ExpressionId,
    native: boolean,
    failed: EndFailure,
): Destroy | EndCall {
    if (page.program.types.open(type)) {
        const operation = page.layout.families.elementOperation(page.body, type);
        const executor = operation > 2;
        return failed !== null || operation === 2 || operation === 4
            ? new EndCall(value, failed, executor)
            : new Destroy(value, operation === 0, executor);
    }
    const executor = page.layout.releaseExecutor(type) !== null;
    return failed !== null || page.layout.releasing.throws(type)
        ? new EndCall(value, failed, executor)
        : new Destroy(value, native, executor);
}

// The end takes a separate field of a receiver out of its home.
function consumed(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    const row = frame.tree.expressionAt(value);
    if (!is<Part>(row) || row.whole) {
        return value;
    }
    let part = row;
    part.taken = true;
    return frame.expression(part);
}

function failingFields(page: Source, root: BindingRef): uint32 {
    const fields = page.program.fieldsOf(page.bindingStorage(root));
    let count: uint32 = 0;
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = page.program.field(page.program.at(fields, i));
            if (field.content.owned() && page.layout.ends(field.type) && page.layout.releasing.throws(field.type)) {
                count += 1;
            }
        }
    }
    return count;
}

export function endsInParts(frame: Frame, page: Source, end: EndValue): boolean {
    const root = end.value.root;
    return (
        is<BindingRef>(root) &&
        rowCount(end.value.path) === 0 &&
        frame.separated.any(root.position) &&
        failingFields(page, root) > 1
    );
}

function endFields(frame: mut<Frame>, page: Source, root: BindingRef, failed: EndFailure): void {
    if (!frame.separated.shared(root.position)) {
        return endSeparated(frame, page, root, failed);
    }
    // The other incoming arm can still own an intact replacement.
    const slot = frame.local(root);
    const present = frame.expression(new Presence(slot, true));
    frame.begin();
    const holder = frame.name(root);
    const whole = ownerValue(frame, holder, true, false);
    const item = consumed(frame, whole);
    frame.statement(bindingStatement(page, root, item, failed));
    const intact = frame.end();
    frame.begin();
    endSeparated(frame, page, root, failed);
    const parts = frame.end();
    frame.statement(new Branch(present, intact, parts));
}

// Several failing ends record their failures, and the last one leaves by the way of the holder.
function endSeparated(frame: mut<Frame>, page: Source, root: BindingRef, failed: EndFailure): void {
    if (failed === null || is<Remember>(failed) || failingFields(page, root) < 2) {
        return writeFields(frame, page, root, failed);
    }
    if (is<SaveEnd>(failed)) {
        throw new Error("The ends of separated fields have no single result");
    }
    let last: Block;
    if (is<PassEnd>(failed)) {
        frame.begin();
        frame.statement(new Return(null, false, true));
        last = frame.end();
    } else {
        last = failed;
    }
    frame.begin();
    writeFields(frame, page, root, new Remember());
    const ends = frame.end();
    frame.statement(new Endings(ends, last));
}

// The end of a holder whose fields have left it in part. Only a field with an end of its own needs a statement.
function writeFields(frame: mut<Frame>, page: Source, root: BindingRef, failed: EndFailure): void {
    const type = page.bindingStorage(root);
    const fields = page.program.fieldsOf(type);
    if (fields === null) {
        throw new Error("A separated holder has no fields");
    }
    const forms = new Forms(page.program, page.layout);
    for (let i = fields.count; i > 0; i -= 1) {
        const field = page.program.field(page.program.at(fields, i - 1));
        if (!field.content.owned() || !page.layout.ends(field.type)) {
            continue;
        }
        const name = frame.separated.find(root.position, i - 1);
        let value: ExpressionId;
        if (name === null) {
            const holder = frame.local(root);
            value = fieldPlace(frame.tree, forms, holder, type, i - 1);
        } else {
            value = ownerValue(frame, name, true, false);
        }
        const native = page.layout.families.nativeField(type, i - 1, field.type);
        const item = consumed(frame, value);
        const failure = page.layout.releasing.throws(field.type) ? failed : null;
        frame.statement(endStatement(page, field.type, item, native, failure));
    }
}

// While a finalizer runs, the result that waits for it stands in the pending slot and no longer in its own binding.
function pendingValue(frame: mut<Frame>, page: Source, id: BindingRef): ExpressionId | null {
    const active = frame.context;
    if (!frame.insideFinalizer || active === null) {
        return null;
    }
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(active.body).kind;
    if (!is<Sequence>(node)) {
        return null;
    }
    const enter = eventAt(page.body, node.enter).at(active.context);
    for (let i: uint32 = 0; i < rowCount(enter.context.waiting); i += 1) {
        const waiting = rowAt(enter.context.waiting, i);
        const pending = waiting.pending;
        const held = pending.payload;
        if (
            !is<ReturnResult>(pending.reason) ||
            held === null ||
            held.position !== id.position ||
            returningReceiver(page.body, pending)
        ) {
            continue;
        }
        const site = waiting.protect.node;
        if (is<StatementRef>(site)) {
            const owner: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(site).kind;
            if (is<Protected>(owner) && owner.finalizer !== null) {
                frame.usesPending = true;
                const name = frame.name(held);
                return frame.expression(new PendingPart(owner.finalizer.position, name));
            }
        }
        throw new Error("Missing finalizer for a waiting return");
    }
    return null;
}

// The end of one selected value.
export function writeEnd(frame: mut<Frame>, page: Source, end: End, failed: EndFailure, input: CleanupInput): void {
    if (is<EndValue>(end)) {
        const child = input;
        const root = end.value.root;
        if (
            is<BindingRef>(child) &&
            is<BindingRef>(root) &&
            root.position === child.position &&
            rowCount(end.value.path) === 0
        ) {
            frame.statement(new EndCall(null, failed, false));
            return;
        }
        // Building a place records a read. A selected end with no Rust work must not read the binding.
        const disposal = is<BindingRef>(root) && frame.disposals.lookup(root.position, 0) !== null;
        if (!disposal && failed === null && !page.needsEnd(end)) {
            return;
        }
        const form = page.body.form;
        const assembled = frame.assembled;
        if (
            !assembled &&
            is<ConstructorBody>(form) &&
            is<BindingRef>(root) &&
            form.receiver.position === root.position &&
            rowCount(end.value.path) === 0
        ) {
            // The parts were written on ways that only this end's own test brings together.
            assembleReceiver(frame, page, true);
        }
        const whole = is<BindingRef>(root) && rowCount(end.value.path) === 0 ? root : null;
        if (whole !== null && frame.separated.any(whole.position)) {
            return endFields(frame, page, whole, failed);
        }
        const value =
            whole === null
                ? location(frame, page, end.value)
                : (pendingValue(frame, page, whole) ?? ownerValue(frame, whole, true, false));
        endHeld(frame, page, end, failed, value);
        frame.assembled = assembled;
    } else if (is<EndOffer>(end)) {
        const action = new EndCall(null, failed, false);
        frame.statement(action);
    } else if (is<EndRange>(end)) {
        if (!is<RangeCall>(input) || !samePoint(input.at, end.bounds)) {
            throw new Error("Range end has no matching Rust invocation");
        }
        let action = new EndCall(input.value, failed, false);
        action.range = true;
        frame.statement(action);
    } else {
        const direct = frame.directTarget(end.binding);
        if (direct !== null && rowCount(page.layout.selection.environment(direct)) === 0) {
            // The value is a native function. It has no storage of its own.
            return;
        }
        const offered = frame.offered;
        if (offered !== null && offered.position === end.binding.position) {
            return;
        }
        if (frame.separated.any(end.binding.position)) {
            return endFields(frame, page, end.binding, null);
        }
        // A structure of any depth ends by the loop of its own release, not by one nested drop for each level.
        const action = page.layout.families.bindingEnd(page.body, end.binding);
        const native = action.native;
        const own = !native && action.needed && !action.fails;
        const executor = own && action.executor;
        if (native || own) {
            const value = pendingValue(frame, page, end.binding) ?? frame.local(end.binding);
            frame.statement(new Destroy(value, native, executor));
        }
    }
}

export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const target = frame.flag(change.guard);
        const except = change.unless;
        if (except === null) {
            frame.mark(target, change.value);
        } else {
            const key = frame.flag(except);
            const test = frame.tree.read(key);
            frame.begin();
            frame.mark(target, change.value);
            const no = frame.end();
            frame.begin();
            const yes = frame.end();
            frame.statement(new Branch(test, yes, no));
        }
    }
}
