import type { TypeId } from "@types/rows/type-rows";
import { CallSignature } from "@core/storage/signature";
import { directArgument } from "../../layout/loans/forms.js";
import { Deref, Impossible, Lend } from "@program/targets/control/events";
import { declare } from "../frame/bindings.js";
import { MachineTarget, Storage, ListAction, SliceAction, listInsert } from "@core/operations/machine";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import { kindNever, kindTask, kindVoid } from "@types/domains/domains";
import { TruthLiteral, keywordEmpty } from "../../tree/literal.js";
import { SelectOnly } from "@program/targets/control/events";
import { checkDelivery } from "../../selection/async.js";
import type { Fault } from "@types/domains/operators";
import {
    type ExpressionKind,
    type ThroughLoan,
    type Initializer,
    Literal,
    Element,
    Field,
    SharedField,
    ArmValue,
    FieldGroup,
    AppendRange,
    Read,
    Projection,
    TypeTest,
    Cast,
    Scalar,
    Negate,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Fill,
    Interpolate,
    FunctionValue,
    Call,
    Start,
    Wait,
} from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef, type Point } from "@core/bodies/structure";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { type Outcome, type Location, type Suspension, Use } from "@program/targets/control/events";
import {
    Host,
    type Target,
    DispatchSlot,
    Forward,
    type Invocation,
    Submissions,
} from "@program/targets/control/bodies";
import { Address, content, held, fieldAddress, fieldRow, emptyObject, Stored } from "../values/place.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

import { IdList } from "@base/identity/list";
import { type List, replaceRow, appendRow, createList, popRow, rowAt, rowCount } from "@platform/list";
import { BoundCheck, type Event, Path } from "@program/targets/control/events";
import { UnionShape, ArrayShape, ListShape, SliceShape } from "../../layout/model/shape.js";
import { runtimeBackground, runtimeObserved, runtimeTakeTask } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { same } from "../adapters/helper.js";
import { Spread, Assign, Choice, type Expression } from "../../tree/expression.js";
import {
    operatorAdd,
    operatorAnd,
    operatorAwait,
    operatorCoalesce,
    operatorNot,
    operatorOr,
} from "../../tree/operator.js";
import { Caught, Protect, Evaluate, If, type Statement, Variable } from "../../tree/statement.js";
import { complete, quiet, onExit, protectedWork } from "../cleanup/entries.js";
import { releaser } from "../cleanup/release.js";
import { eventAt, outcomesAt, samePoint, silent, silentTransfer } from "../frame/events.js";
import { invoke2, list, binary, type ExpressionId, integer, member, reference, unary } from "../frame/expression.js";
import { FaultSite } from "../frame/frame.js";
import { activeCase, resume, suspend } from "../suspension/resume.js";
import { emptyArray, emptyList, zeroArray } from "../values/array.js";
import { constantValue } from "../values/constant.js";
import { arithmetic, convert, relation, single } from "../values/number.js";
import { formatted, joined } from "../values/text.js";
import { active, present, untagged } from "../values/union.js";
import { buildView } from "../values/view.js";
import { checkBound } from "./bounds.js";
import { invoke } from "./calls.js";
import { closure } from "./closures.js";
import { appendRange, installField } from "./construction.js";
import { observe, represented, save, wholeBinding } from "./places.js";

export function writeExpression(frame: mut<Frame>, source: Source, id: ExpressionRef, passLocation: boolean): Stored {
    const site = source.body.expression(id).site;
    const mark = frame.link.tree.current;
    frame.link.from(source.program, site);
    let result = selected(frame, source, id, passLocation);
    const row = source.body.expression(id);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    const acquire = is<Read>(kind) ? kind.acquire : is<Projection<Use>>(kind) ? kind.acquire : null;
    if (acquire !== null && !quiet(frame, source, acquire)) {
        result = held(frame, result);
        complete(frame, source, acquire);
    }
    frame.link.tree.from(mark);
    return result;
}

export function writeUse(frame: mut<Frame>, source: Source, use: Use): Stored {
    return operand(frame, source, use, true);
}

export function writeValue(frame: mut<Frame>, source: Source, use: Use): ExpressionId {
    const input = operand(frame, source, use, false);
    return load(frame, input);
}

function operand(frame: mut<Frame>, source: Source, use: Use, passLocation: boolean): Stored {
    const value = writeExpression(frame, source, use.expression, passLocation);
    const child = source.body.expression(use.expression);
    if (source.program.types.kind(child.type).same(kindTask)) {
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = child.kind;
        if (is<Call<Use, Invocation>>(kind) && !kind.target.retainsTask) {
            const watched = frame.link.invoke1(runtimeObserved, value.value);
            return observedUse(frame, source, use, new Stored(watched, null), passLocation);
        }
    }
    return observedUse(frame, source, use, value, passLocation);
}

export function transferUse(frame: mut<Frame>, source: Source, use: Use): Stored {
    const value = writeExpression(frame, source, use.expression, true);
    return observedUse(frame, source, use, value, true);
}

function observedUse(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    const row = source.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (source.program.types.kind(row.type).same(kindNever)) {
        return is<Call<Use, Invocation>>(kind)
            ? delivery(frame, source, eventAt(source.body, kind.invoke), value)
            : value;
    }
    const home = use.save;
    const place: borrow<Location | null> = use.place;
    let saved: Stored;
    if (
        home !== null &&
        is<Lend>(use.access) &&
        place !== null &&
        is<BindingRef>(place.root) &&
        home.position === place.root.position &&
        rowCount(place.path) === 0 &&
        source.body.binding(home).mode.owned()
    ) {
        // The location is the new owner itself. Establish it before the loan.
        const stored = save(frame, source, use, value);
        saved = observe(frame, source, use, stored, passLocation);
    } else {
        const observed = observe(frame, source, use, value, passLocation);
        saved = save(frame, source, use, observed);
    }
    if (is<Call<Use, Invocation>>(kind)) {
        saved = delivery(frame, source, eventAt(source.body, kind.invoke), saved);
    }
    if (quiet(frame, source, use.observe)) {
        return saved;
    }
    const ready = is<SelectOnly>(use.access) ? saved : held(frame, saved);
    complete(frame, source, use.observe);
    return ready;
}

export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): Stored {
    return new Stored(constantValue(frame.link, source.program, source.layout, node.constant), null);
}

export function writeRead(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Read): Stored {
    const root = node.root;
    if (is<BindingRef>(root)) {
        return new Stored(frame.homes.value(root), null);
    }
    return new Stored(frame.link.constant(source.program, root), null);
}

export function writeProjection(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Projection<Use>): Stored {
    let value = writeValue(frame, source, node.base);
    const type = source.body.expression(node.base.expression).type;
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Field>(part)) {
        const address = fieldAddress(frame, source, type, part.position, value);
        value = content(frame.link.tree, address);
        const place: borrow<Location | null> = source.body.expression(id).place;
        if (
            address.companion !== null &&
            place !== null &&
            rowCount(place.path) !== 0 &&
            is<Deref>(rowAt(place.path, rowCount(place.path) - 1))
        ) {
            return new Stored(value, address.companion);
        }
        return new Stored(value, address);
    } else if (is<SharedField>(part)) {
        if (source.layout.shapes.tagged(type)) {
            value = member(frame.link.tree, value, "value");
        }
        const address = new Address(value, null, part.name, null);
        return new Stored(content(frame.link.tree, address), address);
    } else if (is<ArmValue>(part)) {
        if (source.layout.shapes.encloses(type, part.type)) {
            const nullable = source.layout.shapes.nullable(part.type);
            const input = nullable ? frame.keep(value, null) : value;
            value = untagged(frame.link.tree, input, nullable);
        }
    } else if (is<Element<Use>>(part)) {
        value = frame.keep(value, null);
        const given = writeUse(frame, source, part.selector);
        let index = load(frame, given);
        bounds(frame, source, part.bounds, value);
        const shape = source.layout.shapes.at(type);
        if (is<SliceShape>(shape)) {
            const start = member(frame.link.tree, value, "start");
            index = binary(frame.link.tree, operatorAdd, start, index);
        }
        if (is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed)) {
            value = member(frame.link.tree, value, "data");
        }
        return new Stored(value, index);
    }
    return new Stored(value, null);
}

export function writeTypeTest(frame: mut<Frame>, source: Source, id: ExpressionRef, node: TypeTest<Use>): Stored {
    const type = source.body.expression(node.value.expression).type;
    const input = writeUse(frame, source, node.value);
    const value = frame.keep(input.value, null);
    if (rowCount(node.types) === 0 || !is<UnionShape>(source.layout.shapes.at(type))) {
        let matches = false;
        for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
            if (type.same(rowAt(node.types, i))) {
                matches = true;
            }
        }
        return new Stored(frame.link.tree.addExpression(new TruthLiteral(matches)), null);
    }
    let result = active(frame.link.tree, source.layout, type, value, rowAt(node.types, 0));
    for (let i: uint32 = 1; i < rowCount(node.types); i += 1) {
        const test = active(frame.link.tree, source.layout, type, value, rowAt(node.types, i));
        result = binary(frame.link.tree, operatorOr, result, test);
    }
    return new Stored(result, null);
}

export function writeCast(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Cast<Use>,
    passLocation: boolean,
): Stored {
    const input = operand(frame, source, node.value, passLocation || node.delivery !== null);
    const to = source.body.expression(id).type;
    const numeric = node.numeric;
    if (numeric !== null) {
        const point = fault(source, id);
        if (point === null) {
            return new Stored(convert(frame, numeric, input.value, null), null);
        }
        const check = eventAt(source.body, point);
        const outside = !silent(source, outcomesAt(check, frame, source).failed, frame.limits);
        const raw = outside ? frame.keep(input.value, null) : input.value;
        frame.enter();
        const result = convert(frame, numeric, raw, new FaultSite("Convert", check.site));
        return protectedOperation(frame, source, check, new Stored(result, null), false);
    }
    const delivery = node.delivery;
    if (delivery !== null) {
        return new Stored(buildView(frame, source, delivery, input), null);
    }
    return writeAs(frame, source, node.value, to, input);
}

export function writeScalar(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Scalar<Use>): Stored {
    // Left spines can be much deeper than native or compiler recursion permits.
    let parents = createList<ExpressionRef>();
    let current = id;
    let child = node.left.expression;
    while (true) {
        const nested: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(child).kind;
        if (!is<Scalar<Use>>(nested)) {
            break;
        }
        appendRow(parents, current);
        current = child;
        child = nested.left.expression;
    }
    const first: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(current).kind;
    if (!is<Scalar<Use>>(first)) {
        throw new Error("Expected a scalar at the base of the operand chain");
    }
    let left = writeUse(frame, source, first.left);
    let height: uint32 = 0;
    while (true) {
        const row = source.body.expression(current);
        frame.link.from(source.program, row.site);
        const operation: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
        if (!is<Scalar<Use>>(operation)) {
            throw new Error("Invalid pending scalar");
        }
        const right: borrow<Use | null> = operation.right;
        let value: ExpressionId;
        if (right === null) {
            value = single(frame, operation.operation, left.value);
        } else {
            const args = pair(frame, source, left.value, right);
            const point = fault(source, current);
            if (point === null) {
                value = arithmetic(frame, operation.operation, args.at(0), args.at(1), null);
            } else {
                const check = eventAt(source.body, point);
                const outside = !silent(source, outcomesAt(check, frame, source).failed, frame.limits);
                const a = outside ? frame.keep(args.at(0), null) : args.at(0);
                const b = outside ? frame.keep(args.at(1), null) : args.at(1);
                frame.enter();
                const site = new FaultSite("Arithmetic", check.site);
                const raw = arithmetic(frame, operation.operation, a, b, site);
                value = protectedOperation(frame, source, check, new Stored(raw, null), false).value;
            }
        }
        height += 1;
        if (height === 100) {
            value = frame.keep(value, null);
            height = 0;
        }
        left = new Stored(value, null);
        if (rowCount(parents) === 0) {
            return left;
        }
        current = popRow(parents);
        const parent: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(current).kind;
        if (!is<Scalar<Use>>(parent)) {
            throw new Error("Invalid scalar parent");
        }
        left = observedUse(frame, source, parent.left, left, true);
    }
}

export function writeNegate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Negate<Use>): Stored {
    const value = writeUse(frame, source, node.value);
    return new Stored(unary(frame.link.tree, operatorNot, value.value), null);
}

export function writeCompare(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Compare<Use>): Stored {
    const left = writeUse(frame, source, node.left);
    const args = pair(frame, source, left.value, node.right);
    return new Stored(binary(frame.link.tree, relation(node.relation), args.at(0), args.at(1)), null);
}

export function writePrefix(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Prefix<Use>,
    passLocation: boolean,
): Stored {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const value = writeValue(frame, source, rowAt(node.effects, i));
        frame.effect(value);
    }
    return operand(frame, source, node.result, passLocation);
}

export function writeConditional(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
    passLocation: boolean,
): Stored {
    const given = writeUse(frame, source, node.test);
    const test = decision(frame, source, node.test, given, false);
    const type = source.body.expression(id).type;
    const known = knownDecision(frame, source, node.test.decision);
    if (known !== null) {
        frame.effect(test.value);
        if (known) {
            const chosen = operand(frame, source, node.yes, passLocation);
            return writeAs(frame, source, node.yes, type, chosen);
        }
        const chosen = operand(frame, source, node.no, passLocation);
        return writeAs(frame, source, node.no, type, chosen);
    }
    frame.enter();
    const yesValue = operand(frame, source, node.yes, passLocation);
    const yes = writeAs(frame, source, node.yes, type, yesValue);
    let first = frame.leave();
    frame.enter();
    const noValue = operand(frame, source, node.no, passLocation);
    const no = writeAs(frame, source, node.no, type, noValue);
    let second = frame.leave();
    if (first.count() === 0 && second.count() === 0 && yes.key === null && no.key === null) {
        return new Stored(frame.link.tree.addExpression(new Choice(test.value, yes.value, no.value)), null);
    }
    const result = temporary(frame, yes.key !== null || no.key !== null);
    assign(frame, first, result, yes);
    assign(frame, second, result, no);
    const a = frame.link.tree.block(first);
    const b = frame.link.tree.block(second);
    frame.statement(new If(test.value, a, b));
    return result;
}

export function writeShortCircuit(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): Stored {
    return shortcut(frame, source, id, node, false);
}

export function writeCoalesce(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Coalesce<Use>,
    passLocation: boolean,
): Stored {
    return shortcut(frame, source, id, node, passLocation);
}

function initializer(frame: mut<Frame>, source: Source, type: TypeId, part: Initializer<Use>): Stored {
    const shape = source.layout.shapes.at(type);
    const target = is<ArrayShape>(shape)
        ? shape.element
        : is<ListShape>(shape)
          ? shape.element
          : fieldRow(source, type, part.position).type;
    const input = writeUse(frame, source, part.value);
    return writeAs(frame, source, part.value, target, input);
}

export function writeConstruct(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Construct<Use>): Stored {
    const type = source.body.expression(id).type;
    const shape = source.layout.shapes.at(type);
    if (
        is<ListShape>(shape) &&
        !shape.packed &&
        same(source.layout, shape.element) &&
        directList(frame, source, node, shape.element)
    ) {
        return literalList(frame, source, node);
    }
    const receiver = frame.homes.value(node.receiver);
    let initial: ExpressionId;
    if (is<ArrayShape>(shape)) {
        initial = emptyArray(frame.link.tree, shape);
    } else if (is<ListShape>(shape)) {
        const zero = integer(frame.link.tree, 0);
        initial = emptyList(frame.link, shape, zero);
    } else {
        initial = emptyObject(frame, source, type);
    }
    declare(frame, source, node.receiver, new Stored(initial, null));
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part)) {
            const spread = writeUse(frame, source, part.source);
            appendRange(frame, source, receiver, part, spread);
        } else if (is<FieldGroup<Use>>(part)) {
            const value = writeUse(frame, source, part.source);
            const saved = part.source.save;
            if (saved === null || saved.position !== part.binding.position) {
                declare(frame, source, part.binding, value);
            }
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                const input = initializer(frame, source, type, field);
                installField(frame, source, receiver, field, input);
            }
        } else {
            const input = initializer(frame, source, type, part);
            installField(frame, source, receiver, part, input);
        }
    }
    complete(frame, source, node.complete);
    return new Stored(receiver, null);
}

export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): Stored {
    const shape = source.layout.shapes.at(source.body.expression(id).type);
    if (!is<ArrayShape>(shape)) {
        throw new Error("Fill requires a closed array shape");
    }
    return new Stored(zeroArray(frame.link.tree, source.layout.shapes, shape), null);
}

export function writeInterpolate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Interpolate<Use>): Stored {
    let parts = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const type = source.body.expression(part.expression).type;
        const value = writeUse(frame, source, part);
        const text = formatted(frame, source, type, value.value);
        parts.append(frame.keep(text, null));
    }
    return new Stored(joined(frame, parts), null);
}

export function writeFunctionValue(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
    forward: Forward | null,
): Stored {
    let captures = createList<Stored>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const use = rowAt(node.captures, i);
        const root = wholeBinding(use);
        if (is<Lend>(use.access) && use.save === null && root !== null && source.body.binding(root).storage.captured) {
            // A nested lexical loan keeps the same live binding across the whole dereference.
            operand(frame, source, use, false);
            appendRow(captures, new Stored(frame.homes.base(root), frame.homes.key(root)));
        } else {
            const item = writeUse(frame, source, use);
            appendRow(captures, held(frame, item));
        }
    }
    return new Stored(closure(frame, source, node, captures, forward), null);
}

// Retain the part of the JS argument list still awaiting evaluation. The
// cursor moves only forwards, even with one prefix per argument.
function holdInputs(frame: mut<Frame>, inputs: mut<List<Stored>>, first: uint32): uint32 {
    const limit = rowCount(inputs);
    for (let i = first; i < limit; i += 1) {
        const original = rowAt(inputs, i);
        const value = held(frame, original);
        replaceRow(inputs, i, value);
    }
    return limit;
}

export function writeCall(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    kernel: Forward | Submissions | null,
): Stored {
    let args = createList<Stored>();
    let first: uint32 = 0;
    const callee: borrow<Use | null> = node.callee;
    if (callee !== null) {
        const callable = writeExpression(frame, source, callee.expression, false);
        const name = observedUse(frame, source, callee, callable, false);
        // Calling a member would bind its base as this. Read the function first.
        const direct = frame.link.tree.isName(name.value);
        appendRow(args, direct ? name : held(frame, name));
    }
    const receiver: borrow<Use | null> = node.receiver;
    const skip: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < rowCount(node.inputs) + skip; i += 1) {
        frame.enter();
        const item =
            i === 0 && receiver !== null
                ? callInput(frame, source, node.target, receiver, i)
                : callInput(frame, source, node.target, rowAt(node.inputs, i - skip), i);
        const prefix = frame.leave();
        if (prefix.count() !== 0) {
            first = holdInputs(frame, args, first);
            for (let j: uint32 = 0; j < prefix.count(); j += 1) {
                frame.include(prefix.at(j));
            }
        }
        appendRow(args, item);
    }
    const event = eventAt(source.body, node.invoke);
    const target: borrow<Target> = node.target.target;
    let barrier =
        !quiet(frame, source, node.handoff) ||
        is<DispatchSlot>(target) ||
        is<MachineTarget>(target) ||
        is<Submissions>(kernel) ||
        (callee !== null && is<Forward>(kernel));
    if (!barrier && event.reachable) {
        const outcomes = outcomesAt(event, frame, source);
        barrier = !silent(source, outcomes.failed, frame.limits);
    }
    if (barrier) {
        holdInputs(frame, args, first);
    }
    if (is<MachineTarget>(target) && is<ListAction>(target.operation) && listInsert.same(target.operation.action)) {
        const row = source.body.expression(id);
        const base = load(frame, rowAt(args, 0));
        for (let i: uint32 = 0; i < rowCount(row.events); i += 1) {
            const event = rowAt(row.events, i);
            if (event.reachable && is<BoundCheck>(event.check)) {
                checkBound(frame, source, event.check, event.site, base);
            }
        }
    }
    complete(frame, source, node.handoff);
    const effect = source.program.types.kind(source.body.expression(id).type).same(kindVoid);
    frame.enter();
    const value = invoke(frame, source, node, args, kernel);
    return protectedOperation(frame, source, event, value, effect);
}

export function writeStart(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Start<Use>): Stored {
    const task = transferUse(frame, source, node.task);
    if (!node.background) {
        return task;
    }
    const type = source.program.types.argument(source.body.expression(node.task.expression).type, 0);
    let inputs = new IdList<Expression>();
    inputs.append(frame.keep(task.value, "task"));
    inputs.append(releaser(frame.link, source.program, source.layout, type));
    inputs.append(frame.link.taskFrame(source.program, source.layout.selection.facts.driver.frame));
    inputs.append(frame.executorValue());
    const report = source.layout.selection.facts.driver.report;
    if (report === null) {
        throw new Error("Missing selected background reporter");
    }
    const notify = frame.link.instance(source.program, report);
    frame.enter();
    const admit = frame.link.invoke(runtimeBackground, inputs);
    frame.effect(admit);
    const body = frame.leave();
    const attempt = frame.link.tree.block(body);
    const error = frame.link.tree.bindings.add(new Binding("error"));
    frame.enter();
    const reporter = reference(frame.link.tree, notify);
    const failure = reference(frame.link.tree, error);
    const background = frame.link.tree.addExpression(new TruthLiteral(true));
    const call = invoke2(frame.link.tree, reporter, failure, background);
    frame.effect(call);
    const items = frame.leave();
    const handler = frame.link.tree.block(items);
    frame.statement(new Protect(attempt, new Caught(error, handler, null)));
    return new Stored(frame.link.tree.addExpression(keywordEmpty), null);
}

export function writeWait(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Wait<Use, Suspension>): Stored {
    const task = transferUse(frame, source, node.task);
    const driver = source.layout.selection.facts.driver;
    const producer: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(
        node.task.expression,
    ).kind;
    let native = driver.frame === null;
    if (is<Call<Use, Invocation>>(producer) && !producer.target.retainsTask) {
        const target: borrow<Target> = producer.target.target;
        if (is<Id<InstanceKey>>(target)) {
            native = native || source.program.instance(target).form.waits;
        } else if (is<Id<ClosureKey>>(target)) {
            native = native || source.program.closure(target).form.waits;
        }
    }
    const promise = native ? task.value : frame.link.invoke1(runtimeTakeTask, task.value);
    const waiting: borrow<Suspension> = node.waiting;
    const at = eventAt(source.body, waiting.point);
    if (at.reachable) {
        suspend(frame, source, waiting);
    }
    const effect = source.program.types.kind(source.body.expression(id).type).same(kindVoid);
    frame.enter();
    const value = unary(frame.link.tree, operatorAwait, promise);
    const received = protectedOperation(frame, source, at, new Stored(value, null), effect);
    const result = delivery(frame, source, at, received);
    frame.enter();
    if (at.reachable) {
        const position = activeCase(frame, source, waiting);
        resume(frame, source, waiting, rowAt(waiting.cases, position));
    } else {
        complete(frame, source, waiting.ready);
    }
    const after = frame.leave();
    const saved = after.count() === 0 ? result : held(frame, result);
    for (let i: uint32 = 0; i < after.count(); i += 1) {
        frame.include(after.at(i));
    }
    return saved;
}

function selected(frame: mut<Frame>, source: Source, id: ExpressionRef, passLocation: boolean): Stored {
    const row = source.body.expression(id);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Literal>(kind)) {
        return writeLiteral(frame, source, id, kind);
    }
    if (is<Read>(kind)) {
        return writeRead(frame, source, id, kind);
    }
    if (is<Projection<Use>>(kind)) {
        return writeProjection(frame, source, id, kind);
    }
    if (is<TypeTest<Use>>(kind)) {
        return writeTypeTest(frame, source, id, kind);
    }
    if (is<Cast<Use>>(kind)) {
        return writeCast(frame, source, id, kind, passLocation);
    }
    if (is<Scalar<Use>>(kind)) {
        return writeScalar(frame, source, id, kind);
    }
    if (is<Negate<Use>>(kind)) {
        return writeNegate(frame, source, id, kind);
    }
    if (is<Compare<Use>>(kind)) {
        return writeCompare(frame, source, id, kind);
    }
    if (is<Prefix<Use>>(kind)) {
        return writePrefix(frame, source, id, kind, passLocation);
    }
    if (is<Conditional<Use>>(kind)) {
        return writeConditional(frame, source, id, kind, passLocation);
    }
    if (is<ShortCircuit<Use>>(kind)) {
        return writeShortCircuit(frame, source, id, kind);
    }
    if (is<Coalesce<Use>>(kind)) {
        return writeCoalesce(frame, source, id, kind, passLocation);
    }
    if (is<Construct<Use>>(kind)) {
        return writeConstruct(frame, source, id, kind);
    }
    if (is<Fill>(kind)) {
        return writeFill(frame, source, id, kind);
    }
    if (is<Interpolate<Use>>(kind)) {
        return writeInterpolate(frame, source, id, kind);
    }
    if (is<FunctionValue<Use>>(kind)) {
        return writeFunctionValue(frame, source, id, kind, is<Forward>(row.kernel) ? row.kernel : null);
    }
    if (is<Call<Use, Invocation>>(kind)) {
        return writeCall(frame, source, id, kind, row.kernel);
    }
    if (is<Start<Use>>(kind)) {
        return writeStart(frame, source, id, kind);
    }
    if (is<Wait<Use, Suspension>>(kind)) {
        return writeWait(frame, source, id, kind);
    }
    throw new Error("Unknown selected expression");
}

function load(frame: mut<Frame>, value: Stored): ExpressionId {
    const field = value.field;
    if (field !== null && field.companion !== null) {
        return content(frame.link.tree, new Address(value.value, field.companion, null, null));
    }
    return value.key === null ? value.value : content(frame.link.tree, new Address(value.value, value.key, null, null));
}

export function bounds(frame: mut<Frame>, source: Source, point: Point, base: ExpressionId | null): void {
    const event = eventAt(source.body, point);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (event.reachable && is<BoundCheck>(check)) {
        checkBound(frame, source, check, event.site, base);
    }
}

function fault(source: Source, id: ExpressionRef): Point | null {
    const row = source.body.expression(id);
    for (let i: uint32 = 0; i < rowCount(row.events); i += 1) {
        const event = rowAt(row.events, i);
        if (event.reachable && event.check !== null) {
            return event.point;
        }
    }
    return null;
}

function pair(frame: mut<Frame>, source: Source, left: ExpressionId, right: Use): IdList<Expression> {
    frame.enter();
    const value = writeUse(frame, source, right);
    const statements = frame.leave();
    let pair = new IdList<Expression>();
    pair.append(statements.count() === 0 ? left : frame.keep(left, null));
    for (let i: uint32 = 0; i < statements.count(); i += 1) {
        frame.include(statements.at(i));
    }
    pair.append(value.value);
    return move(pair);
}

function variable(frame: mut<Frame>): ExpressionId {
    const id = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(id, null));
    return reference(frame.link.tree, id);
}

function temporary(frame: mut<Frame>, keyed: boolean): Stored {
    const base = variable(frame);
    return new Stored(base, keyed ? variable(frame) : null);
}

function assign(frame: mut<Frame>, items: mut<IdList<Statement>>, result: Stored, value: Stored): void {
    const write = frame.link.tree.addExpression(new Assign(result.value, value.value));
    items.append(frame.link.tree.addStatement(new Evaluate(write)));
    const key = result.key;
    const other = value.key;
    if (key !== null && other !== null) {
        const store = frame.link.tree.addExpression(new Assign(key, other));
        items.append(frame.link.tree.addStatement(new Evaluate(store)));
    }
}

function shortcut(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use> | Coalesce<Use>,
    passLocation: boolean,
): Stored {
    const type = source.body.expression(id).type;
    const left: borrow<Use> = is<ShortCircuit<Use>>(node) ? node.left : node.left;
    const right: borrow<Use> = is<ShortCircuit<Use>>(node) ? node.right : node.fallback;
    const decisive: boolean | null = is<ShortCircuit<Use>>(node) ? node.decisive : null;
    const given = operand(frame, source, left, passLocation);
    const tested = decision(frame, source, left, given, decisive === null);
    const initial = writeAs(frame, source, left, type, tested);
    if (!source.body.expression(right.expression).reachable) {
        return initial;
    }
    const known = knownDecision(frame, source, left.decision);
    if (known !== null) {
        if (known === (decisive === null ? true : decisive)) {
            return initial;
        }
        frame.effect(initial.value);
        const chosen = operand(frame, source, right, passLocation);
        return writeAs(frame, source, right, type, chosen);
    }
    frame.enter();
    const fallback = operand(frame, source, right, passLocation);
    const alternative = writeAs(frame, source, right, type, fallback);
    let items = frame.leave();
    if (items.count() === 0 && initial.key === null && alternative.key === null) {
        const op = decisive === null ? operatorCoalesce : decisive ? operatorOr : operatorAnd;
        return new Stored(binary(frame.link.tree, op, initial.value, alternative.value), null);
    }
    const result = temporary(frame, initial.key !== null);
    let before = new IdList<Statement>();
    assign(frame, before, result, initial);
    for (let i: uint32 = 0; i < before.count(); i += 1) {
        frame.include(before.at(i));
    }
    assign(frame, items, result, alternative);
    const body = frame.link.tree.block(items);
    const current = load(frame, result);
    const test = decisive === null ? present(frame.link.tree, current) : current;
    const enter = decisive !== null && !decisive ? test : unary(frame.link.tree, operatorNot, test);
    frame.statement(new If(enter, body, null));
    return result;
}

function protectedOperation(frame: mut<Frame>, source: Source, event: Event, value: Stored, effect: boolean): Stored {
    let items = frame.leave();
    if (!event.reachable) {
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            frame.include(items.at(i));
        }
        return value;
    }
    const outcomes = outcomesAt(event, frame, source);
    const failed: borrow<Outcome | null> = outcomes.failed;
    let result = value;
    if (is<Path>(failed) && !silentTransfer(source, failed.transfer, frame.limits)) {
        if (effect) {
            items.append(frame.link.tree.addStatement(new Evaluate(value.value)));
            result = new Stored(frame.link.tree.addExpression(keywordEmpty), null);
        } else {
            result = temporary(frame, value.key !== null);
            assign(frame, items, result, value);
        }
        const block = frame.link.tree.block(items);
        protectedWork(frame, source, block, failed.transfer, null);
    } else {
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            frame.include(items.at(i));
        }
    }
    return result;
}

function delivery(frame: mut<Frame>, source: Source, event: Event, value: Stored): Stored {
    let result = value;
    if (!event.reachable) {
        return result;
    }
    const outcomes = outcomesAt(event, frame, source);
    frame.link.report(checkDelivery(source.program, source.layout, outcomes, event.site));
    if (!silent(source, outcomes.completed, frame.limits)) {
        result = held(frame, result);
        onExit(frame, source, outcomes.completed);
    }
    return result;
}

// A JS literal evaluates these operands in order without any prefix statements.
function directList(frame: Frame, source: Source, node: Construct<Use>, element: TypeId): boolean {
    if (!quiet(frame, source, node.complete)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldGroup<Use>>(part)) {
            return false;
        }
        const point = is<AppendRange<Use>>(part) ? part.install : part.install;
        const event = eventAt(source.body, point);
        if (!quiet(frame, source, point) || event.giveTo !== null) {
            return false;
        }
        if (is<AppendRange<Use>>(part)) {
            const shape = source.layout.shapes.at(source.body.expression(part.source.expression).type);
            if (!part.whole || !is<ListShape>(shape) || shape.packed || !simpleItem(frame, source, part.source)) {
                return false;
            }
        } else if (
            !source.body.expression(part.value.expression).type.same(element) ||
            !simpleItem(frame, source, part.value)
        ) {
            return false;
        }
    }
    return true;
}

function simpleItem(frame: Frame, source: Source, use: Use): boolean {
    const row = source.body.expression(use.expression);
    return use.save === null && quiet(frame, source, use.observe) && (is<Read>(row.kind) || is<Literal>(row.kind));
}

function literalList(frame: mut<Frame>, source: Source, node: Construct<Use>): Stored {
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part)) {
            const value = writeUse(frame, source, part.source);
            items.append(frame.link.tree.addExpression(new Spread(value.value)));
        } else if (!is<FieldGroup<Use>>(part)) {
            items.append(writeUse(frame, source, part.value).value);
        }
    }
    return new Stored(list(frame.link.tree, items), null);
}

export function knownDecision(frame: Frame, source: Source, point: Point | null): boolean | null {
    if (point === null) {
        return null;
    }
    const event = eventAt(source.body, point);
    if (!event.reachable) {
        return null;
    }
    const exits = outcomesAt(event, frame, source);
    if (exits.yes === null || exits.no === null || is<Impossible>(exits.yes) === is<Impossible>(exits.no)) {
        return null;
    }
    return is<Impossible>(exits.no);
}

export function decision(
    frame: mut<Frame>,
    source: Source,
    test: Use | Point,
    result: Stored,
    presence: boolean,
): Stored {
    const point = is<Use>(test) ? test.decision : test;
    if (point === null) {
        return result;
    }
    let input = result;
    if (
        is<Use>(test) &&
        !samePoint(test.handoff, point) &&
        !samePoint(test.handoff, test.observe) &&
        !quiet(frame, source, test.handoff)
    ) {
        input = held(frame, result);
        complete(frame, source, test.handoff);
    }
    const event = eventAt(source.body, point);
    if (!event.reachable) {
        return input;
    }
    const exits = outcomesAt(event, frame, source);
    const yes = !silent(source, exits.yes, frame.limits);
    const no = !silent(source, exits.no, frame.limits);
    if (!yes && !no && silent(source, exits.completed, frame.limits)) {
        return input;
    }
    const saved = held(frame, input);
    onExit(frame, source, exits.completed);
    if (yes || no) {
        const current = load(frame, saved);
        const branch = presence ? present(frame.link.tree, current) : current;
        frame.enter();
        onExit(frame, source, exits.yes);
        const first = frame.leave();
        frame.enter();
        onExit(frame, source, exits.no);
        const second = frame.leave();
        const take = frame.link.tree.block(first);
        const skip = no ? frame.link.tree.block(second) : null;
        frame.statement(new If(branch, take, skip));
    }
    return saved;
}

export function writeAs(frame: mut<Frame>, source: Source, use: Use, target: TypeId, value: Stored): Stored {
    const id = use.save;
    const from =
        id !== null && source.body.binding(id).mode.owned()
            ? source.body.binding(id).type
            : source.body.expression(use.expression).type;
    return represented(frame, source, from, target, value);
}

function callInput(frame: mut<Frame>, source: Source, invocation: Invocation, use: Use, index: uint32): Stored {
    const target: borrow<Target> = invocation.target;
    if (is<MachineTarget>(target)) {
        const direct = is<Storage>(target.operation) || (index === 0 && is<ListAction | SliceAction>(target.operation));
        return operand(frame, source, use, !direct);
    }
    const signature: borrow<CallSignature | TypeId> = invocation.signature;
    let pass = !(index === 0 && is<DispatchSlot>(target));
    if (use.mode.mutable() && is<Id<InstanceKey>>(target) && is<Host>(invocation.domain)) {
        pass = !directArgument(source.layout.shapes, source.layout.selection, target, index);
    }
    const input = operand(frame, source, use, pass);
    const type = is<CallSignature>(signature)
        ? source.program.input(source.program.at(signature.inputs, index)).type
        : source.program.types.parameterType(signature, index);
    return writeAs(frame, source, use, type, input);
}
