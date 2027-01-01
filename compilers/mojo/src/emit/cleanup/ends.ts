import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { samePoint, BindingRef } from "@core/bodies/structure";
import type { ConstantId } from "@core/storage/constant";
import type { InstanceKey, ClosureId } from "@core/storage/key";
import { move, is, Error } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import type { SourceSite } from "@program/rows/program";
import { EndValue, EndRange, EndOffer, ReleaseStorage } from "@program/targets/control/cleanup";
import type { OrderedEnd, End } from "@program/targets/control/cleanup";
import { ArmPath, type Component, Deref, FieldPath, Location, SavedIndex } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Types } from "@types/formation/formation";
import { kindRecord } from "@types/domains/domains";
import { Variable as TypeVariable, type TypeId } from "@types/rows/type-rows";
import type { Guard, Change } from "@program/targets/control/events";
import { runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { foreignCall } from "../adapters/foreign.js";
import type { Installation } from "./route.js";
import { location } from "../expressions/places.js";
import { member, method0, truth, take, negated, reference } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { concreteBase } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { declaredEnding, hooked } from "../releases/ending.js";
import type { Link } from "../frame/link.js";
import { openField } from "../../layout/generic.js";
import { onlyArm } from "../../layout/union.js";
import { movable, still, movedOut } from "../slots/moved.js";
import { wholeParts } from "../slots/split.js";
import { endEnvironment, endsPlanned, endsThrowing } from "../types/environment.js";
import { constantOperand } from "../values/constant.js";
import type { Releasing } from "../../layout/release.js";
import { runtimeTakefrom, runtimeFromnative } from "../../runtime/catalog.js";
import { Binding, temporary } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { receiver } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { Assign, If, Evaluate, Handler, Protect, Raise as Throw, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

function wholeLocal(value: Location): BindingRef | null {
    const root = value.root;
    return is<BindingRef>(root) && rowCount(value.path) === 0 ? root : null;
}

// The type of a place as the declarations write it, or null if no parameter is in it.
function declaredPlace(link: Link, body: SelectedBody, value: Location): TypeId | null {
    const root = value.root;
    if (!is<BindingRef>(root)) {
        return null;
    }
    let closed = body.binding(root).type;
    let type = body.binding(root).declared;
    for (let i: uint32 = 0; i < rowCount(value.path) && type !== null; i += 1) {
        const step: borrow<Component> = rowAt(value.path, i);
        if (link.variables === null || !link.program.types.at(type).open) {
            return null;
        }
        if (is<FieldPath>(step)) {
            type = openMember(link, closed, type, step);
            closed = step.type;
        } else if (is<ArmPath>(step)) {
            const arm = onlyArm(link.program, type);
            type = arm ?? link.names.families.source.arm(type, step.type);
            closed = step.type;
        } else if (is<SavedIndex>(step)) {
            type = link.program.types.argument(type, 0);
            closed = step.type;
        } else if (is<Deref>(step)) {
            closed = step.type;
        } else {
            throw new Error("Expected a place with one declaration");
        }
    }
    return type;
}

// The field of an open record is its argument. The field of a class has the parameters of the class.
function openMember(link: Link, closed: TypeId, owner: TypeId, step: FieldPath): TypeId | null {
    const types: borrow<Types> = link.program.types;
    if (types.kind(owner).same(kindRecord)) {
        return types.argument(owner, step.index);
    }
    const declared = openField(link.program, link.names.families.source, closed, step.index);
    if (declared === null || !types.at(declared).open) {
        return null;
    }
    const shape = types.at(declared).shape;
    if (is<TypeVariable>(shape)) {
        return types.argument(owner, shape.position);
    }
    for (let i: uint32 = 0; i < types.argumentCount(owner); i += 1) {
        const argument = types.at(types.argument(owner, i)).shape;
        if (!is<TypeVariable>(argument) || argument.position !== i) {
            throw new Error("The end of a field of another class needs its own function");
        }
    }
    return declared;
}

function endArrow(frame: mut<Frame>, local: BindingRef, arrow: ClosureId): void {
    if (rowAt(frame.storage, local.position).type === null) {
        return;
    }
    const held = frame.kept(local);
    const place = held ? frame.home(local) : frame.local(local);
    if (!endsPlanned(frame.link, arrow)) {
        if (held) {
            const drop = method0(frame.link.tree, place, "empty");
            frame.statement(new Evaluate(drop, true));
        }
        return;
    }
    const value = held ? method0(frame.link.tree, place, "take") : take(frame.link.tree, place);
    const action = endEnvironment(frame.link, arrow, value, frame.loop);
    if (action !== null) {
        frame.statement(move(action));
    }
}

// Whether Mojo sees a release that can raise.
export function endRaises(reading: Reading, frame: Frame, end: End): boolean {
    const releasing: borrow<Releasing> = frame.link.layout.releasing;
    const local = is<ReleaseStorage>(end) ? end.binding : is<EndValue>(end) ? wholeLocal(end.value) : null;
    const arrow = local === null ? null : rowAt(frame.storage, local.position).arrow;
    if (arrow !== null) {
        return endsThrowing(frame.link, arrow);
    }
    if (is<ReleaseStorage>(end)) {
        return (
            rowAt(frame.storage, end.binding.position).explicitEnd &&
            releasing.throws(reading.body.binding(end.binding).type)
        );
    }
    return is<EndValue>(end) && end.hook === null && releasing.throws(end.type);
}

// The item of a producer that nobody has taken.
function endOffer(reading: Reading, frame: mut<Frame>, value: BindingRef): void {
    if (!frame.link.layout.releasing.has(reading.body.binding(value).type)) {
        return;
    }
    // The item stands in the base of the frame until someone takes it.
    const type = reading.body.binding(value).type;
    const base = concreteBase(frame);
    const offered = member(frame.link.tree, base, "value");
    const waiting = method0(frame.link.tree, offered, "there");
    frame.begin();
    const given = method0(frame.link.tree, offered, "take");
    const declared = reading.body.binding(value).declared;
    const action = declaredEnding(frame.link, declared, type, given, frame.loop);
    frame.statement(move(action));
    const body = frame.end();
    frame.statement(new If(waiting, body, null));
}

export function writeEnd(
    reading: Reading,
    frame: mut<Frame>,
    end: End,
    site: SourceSite,
    installation: Installation | null,
): boolean {
    if (!is<EndValue>(end) || end.hook !== null || endRaises(reading, frame, end)) {
        frame.loud += 1;
    }
    const local = is<ReleaseStorage>(end) ? end.binding : is<EndValue>(end) ? wholeLocal(end.value) : null;
    const arrow = local === null ? null : rowAt(frame.storage, local.position).arrow;
    if (local !== null && arrow !== null) {
        endArrow(frame, local, arrow);
        return false;
    }
    if (is<ReleaseStorage>(end)) {
        if (rowAt(frame.storage, end.binding.position).explicitEnd) {
            const type = reading.body.binding(end.binding).type;
            const held = frame.kept(end.binding);
            const place = held ? frame.home(end.binding) : frame.local(end.binding);
            const owner = held ? method0(frame.link.tree, place, "take") : movedOut(frame.link, type, place);
            const declared = reading.body.binding(end.binding).declared;
            const action = declaredEnding(frame.link, declared, type, owner, frame.loop);
            frame.statement(move(action));
        } else if (frame.kept(end.binding)) {
            const home = frame.home(end.binding);
            const drop = method0(frame.link.tree, home, "empty");
            frame.statement(new Evaluate(drop, true));
        }
        return false;
    }
    if (is<EndRange>(end)) {
        if (!frame.link.layout.releasing.has(end.element)) {
            return false;
        }
        const removed = frame.removed;
        if (removed === null || !samePoint(removed.at, end.bounds)) {
            throw new Error("Missing release at the selected removal");
        }
        frame.statement(new Evaluate(removed.action, true));
        return false;
    }
    if (is<EndOffer>(end)) {
        endOffer(reading, frame, end.value);
        return false;
    }
    if (end.hook === null && !frame.link.layout.releasing.has(end.type)) {
        return false;
    }
    const root = end.value.root;
    const outstanding = frame.outstanding;
    if (
        outstanding !== null &&
        is<BindingRef>(root) &&
        root.position === outstanding.position &&
        rowCount(end.value.path) === 0
    ) {
        // _closechain took Head.inner before calling the parent step.
        if (frame.link.layout.releasing.throws(end.type)) {
            const self = frame.link.tree.addExpression(receiver);
            const base = member(frame.link.tree, self, "base");
            const head = member(frame.link.tree, base, "head");
            const endChild = method0(frame.link.tree, head, "end_child");
            frame.statement(new Evaluate(endChild, true));
        }
        return false;
    }
    const prepared = installation === null ? null : installation.place;
    const pointer = installation === null ? null : installation.pointer;
    const replacing =
        prepared !== null &&
        is<BindingRef>(root) &&
        pointer !== null &&
        pointer === root.position &&
        rowCount(end.value.path) === 1 &&
        is<Deref>(rowAt(end.value.path, 0));
    const place = replacing && prepared !== null ? prepared : location(reading, frame, end.value);
    const hook = end.hook;
    if (hook !== null && !frame.link.layout.releasing.requiresPlan(end.type)) {
        if (is<Id<InstanceKey>>(hook)) {
            const call = hooked(frame.link, hook, place, frame.loop);
            frame.statement(new Evaluate(call, true));
        } else {
            let values = new IdList<Expression>();
            values.append(place);
            const call = foreignCall(frame.link, frame.loop, hook, null, values, null);
            if (frame.link.names.functions.translates(hook)) {
                const at = frame.link.place(site);
                translated(frame, null, call, at);
            } else {
                frame.statement(new Evaluate(call, true));
            }
        }
        return false;
    }
    let item: ExpressionId;
    const whole = wholeParts(frame, end.type, end.value);
    if (whole !== null) {
        item = whole;
    } else if (replacing) {
        item = runtimeCall(frame.link, runtimeTakefrom, place);
    } else if (is<BindingRef>(root) && rowCount(end.value.path) === 0 && frame.kept(root)) {
        const home = frame.home(root);
        item = method0(frame.link.tree, home, "take");
    } else {
        item = movedOut(frame.link, end.type, place);
    }
    const declared = declaredPlace(frame.link, reading.body, end.value);
    const action = declaredEnding(frame.link, declared, end.type, item, frame.loop);
    frame.statement(move(action));
    return replacing || (!movable(frame.link.tree, place) && !still(reading.program, end.type));
}

export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    let reads = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const condition = rowAt(changes, i).unless;
        if (condition !== null) {
            const value = guard(frame, condition);
            reads.append(frame.temporary(value, false));
        }
    }
    let position: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const target = guard(frame, change.guard);
        const value = truth(frame.link.tree, change.value);
        if (change.unless === null) {
            frame.statement(new Assign(target, value));
        } else {
            const test = negated(frame.link.tree, reads.at(position));
            position += 1;
            frame.begin();
            frame.statement(new Assign(target, value));
            const body = frame.end();
            frame.statement(new If(test, body, null));
        }
    }
}

export function guard(frame: Frame, flag: Guard): ExpressionId {
    const known = frame.flags.lookup(flag.scope.position, flag.position);
    if (known === null) {
        throw new Error("Guard outside the active cleanup region");
    }
    return new Id<Expression>(known);
}

export function checkedValue(reading: Reading, frame: mut<Frame>, value: Location | ConstantId): ExpressionId {
    if (is<Location>(value)) {
        return location(reading, frame, value);
    }
    return constantOperand(frame.link, reading.program, value);
}

export function orderedEnd(
    reading: Reading,
    frame: mut<Frame>,
    end: OrderedEnd,
    installation: Installation | null,
): void {
    const work: borrow<End> = end.work;
    if (end.fails || !endRaises(reading, frame, work)) {
        writeEnd(reading, frame, work, end.site, installation);
        return;
    }
    // The type can fail at its end, and the plan has proved that this value does not.
    const loud = frame.loud;
    frame.begin();
    writeEnd(reading, frame, work, end.site, installation);
    const body = frame.end();
    frame.loud = loud;
    protectProved(frame, body);
}

export function sampled(frame: Frame, key: Guard): ExpressionId {
    for (let i = rowCount(frame.samples); i !== 0; i -= 1) {
        const snapshot = rowAt(frame.samples, i - 1);
        if (snapshot.key.scope.position === key.scope.position && snapshot.key.position === key.position) {
            return snapshot.value;
        }
    }
    return guard(frame, key);
}

// The call of a function that raises an error of Mojo. The error leaves it as the Failure of the program.
export function translated(
    frame: mut<Frame>,
    form: Id<Type> | null,
    call: ExpressionId,
    place: ExpressionId,
): ExpressionId | null {
    let result: ExpressionId | null = null;
    frame.begin();
    if (form === null) {
        frame.statement(new Evaluate(call, true));
    }
    let body = frame.end();
    if (form !== null) {
        const name = frame.link.tree.bindings.add(temporary("result", 1));
        frame.statement(new Variable(name, form, null));
        const target = reference(frame.link.tree, name);
        frame.begin();
        frame.statement(new Assign(target, call));
        body = frame.end();
        result = target;
    }
    const error = frame.link.tree.bindings.add(new Binding("error"));
    const given = reference(frame.link.tree, error);
    const moved = take(frame.link.tree, given);
    const failure = runtimeCall2(frame.link, runtimeFromnative, moved, place);
    frame.begin();
    frame.statement(new Throw(failure));
    const handling = frame.end();
    frame.statement(new Protect(body, new Handler(error, handling), null));
    return result;
}

export function protectProved(frame: mut<Frame>, code: Block): void {
    frame.begin();
    frame.unreached();
    const handler = frame.end();
    frame.statement(new Protect(code, new Handler(null, handler), null));
}
