import { distinct } from "../../tree/item.js";
import { Deref, SelectOnly, type Location } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import { completeAt, completedAt } from "../cleanup/entries.js";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import { MachineTarget, ReplaceValue } from "@core/operations/machine";
import { Host, type Target, Callable, signalFailed } from "@program/targets/control/bodies";
import { retainedLoan, storedInput } from "../../layout/loan.js";
import { listHome } from "../frame/bindings.js";
import { fieldOf, armOf, sharedField } from "../values/place.js";
import { tagged } from "../../layout/union.js";
import { CallSignature } from "@core/storage/signature";
import { discard } from "../frame/frame.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Fault } from "@types/domains/operators";
import type { ExpressionKind, ThroughLoan } from "@core/bodies/expressions";
import { rowAt, rowCount } from "@platform/list";
import {
    type PlainSubject,
    compareText,
    compareIdentity,
    relationEqual,
    relationNotEqual,
    relationLess,
    relationLessEqual,
    relationGreater,
} from "@types/domains/operators";
import { floating, kindNever } from "@types/domains/domains";
import { BindingRef, Observe, samePoint } from "@core/bodies/structure";
import { location, measured } from "./places.js";
import { CopyValue, BoundCheck, MeasuredLength, Proven, TestOnly } from "@program/targets/control/events";
import { Field, FieldGroup, Initializer, AppendRange, SharedField, Element, ArmValue } from "@core/bodies/expressions";
import { mark } from "../frame/frame.js";
import { eventAt, decisionAt, nativeAt } from "../frame/events.js";
import { constantOperand, zeroArray } from "../values/constant.js";
import { binaryNumber, unaryNumber, conversion } from "../values/number.js";
import { unionRead, test, widenValue, deliverValue, coalesce } from "../values/union.js";
import { view } from "../values/view.js";
import { fieldAt } from "../../layout/class.js";
import { fieldStorage } from "../types/struct.js";
import { armType } from "../../layout/shape.js";
import type { Selection } from "@program/targets/control/select";
import {
    Binary,
    Child,
    Conditional as NativeConditional,
    DefaultValue,
    Reference,
    Syntax,
    Invoke,
    TaskStart,
} from "../../tree/expression.js";
import { Type } from "../../tree/type.js";
import { Declare, Evaluate, Assign, If, Try, Raise } from "../../tree/statement.js";
import { observe, save, checkBound, finishValue, addressable } from "./places.js";
import { invoke, handoff, protectedValue } from "./calls.js";
import { sliceOf, array, beginAggregate, extentOf, elementOf } from "../values/array.js";
import { initialValue, installField, appendRange, installGroup } from "./construction.js";
import { joinText } from "../values/text.js";
import { environment } from "../types/environment.js";
import { suspend } from "../suspension/resume.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { ExpressionRef, Point } from "@core/bodies/structure";
import {
    Literal,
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
import type { Use, Suspension } from "@program/targets/control/events";
import { Forward, type Invocation, type Submissions } from "@program/targets/control/bodies";

export function writeExpression(frame: mut<Frame>, source: Source, id: ExpressionRef, writable: boolean): uint32 {
    const entry = source.body.expression(id);
    if (!entry.reachable) {
        return frame.add(new DefaultValue());
    }
    const previous = frame.line;
    const site = frame.site;
    frame.site = entry.site;
    const outer = frame.type;
    frame.line = mark(source.program, source.layout.sourceRoot, entry.site);
    frame.type = source.program.types.kind(entry.type).same(kindNever)
        ? new Type("void")
        : armType(source.layout.shapes, entry.type);
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = entry.kind;
    const kernel: borrow<Forward | Submissions | null> = entry.kernel;
    let value: uint32;
    if (is<Literal>(node)) {
        value = writeLiteral(frame, source, id, node);
    } else if (is<Read>(node)) {
        value = writeRead(frame, source, id, node);
    } else if (is<Projection<Use>>(node)) {
        value = writeProjection(frame, source, id, node, writable);
    } else if (is<TypeTest<Use>>(node)) {
        value = writeTypeTest(frame, source, id, node);
    } else if (is<Cast<Use>>(node)) {
        value = writeCast(frame, source, id, node);
    } else if (is<Scalar<Use>>(node)) {
        value = writeScalar(frame, source, id, node);
    } else if (is<Negate<Use>>(node)) {
        value = writeNegate(frame, source, id, node);
    } else if (is<Compare<Use>>(node)) {
        value = writeCompare(frame, source, id, node);
    } else if (is<Prefix<Use>>(node)) {
        value = writePrefix(frame, source, id, node);
    } else if (is<Conditional<Use>>(node)) {
        value = writeConditional(frame, source, id, node, writable);
    } else if (is<ShortCircuit<Use>>(node)) {
        value = writeShortCircuit(frame, source, id, node);
    } else if (is<Coalesce<Use>>(node)) {
        value = writeCoalesce(frame, source, id, node);
    } else if (is<Construct<Use>>(node)) {
        value = writeConstruct(frame, source, id, node);
    } else if (is<Fill>(node)) {
        value = writeFill(frame, source, id, node);
    } else if (is<Interpolate<Use>>(node)) {
        value = writeInterpolate(frame, source, id, node);
    } else if (is<FunctionValue<Use>>(node)) {
        value = writeFunctionValue(frame, source, id, node, is<Forward>(kernel) ? kernel : null);
    } else if (is<Call<Use, Invocation>>(node)) {
        value = writeCall(frame, source, id, node, kernel);
    } else if (is<Start<Use>>(node)) {
        value = writeStart(frame, source, id, node);
    } else if (is<Wait<Use, Suspension>>(node)) {
        value = writeWait(frame, source, id, node);
    } else {
        throw new Error("Unknown selected expression");
    }
    if (is<Read | Projection<Use>>(node)) {
        const acquire = node.acquire;
        if (acquire !== null) {
            completeAt(frame, source, acquire);
        }
    }
    if (is<Conditional<Use>>(node)) {
        value = finishValue(frame, source, node.test.decision, value, writable ? "ref " : "");
    } else if (is<ShortCircuit<Use> | Coalesce<Use>>(node)) {
        value = finishValue(frame, source, node.left.decision, value, writable ? "ref " : "");
    }
    frame.line = previous;
    frame.site = site;
    frame.type = outer;
    return value;
}

export function writeUse(frame: mut<Frame>, source: Source, use: Use): uint32 {
    return writeReceiver(frame, source, use, use.mode.mutable(), false);
}

function writeReceiver(frame: mut<Frame>, source: Source, use: Use, writable: boolean, stored: boolean): uint32 {
    if (!source.body.expression(use.expression).reachable) {
        return frame.add(new DefaultValue());
    }
    const prior = frame.storedResult;
    const previous = frame.resultHome;
    const saved = use.save;
    frame.storedResult = stored || (saved !== null && retainedLoan(source.body.binding(saved).storage));
    frame.resultHome = saved !== null && use.mode.owned() ? frame.homes.local(saved) : null;
    const value = writeExpression(frame, source, use.expression, writable);
    frame.resultHome = previous;
    frame.storedResult = prior;
    decisionAt(frame, source, use.decision);
    if (!eventAt(source.body, use.observe).reachable) {
        return value;
    }
    const outer = frame.type;
    frame.type = frame.routine.expressionTypes[value];
    const place: borrow<Location | null> = use.place;
    let operand = value;
    if (
        frame.type.address &&
        !stored &&
        place !== null &&
        rowCount(place.path) !== 0 &&
        is<Deref>(rowAt(place.path, rowCount(place.path) - 1))
    ) {
        frame.type.address = false;
        operand = frame.add(new Syntax(["", ".Value"], [value]));
    }
    if (is<SelectOnly>(use.access) && use.save === null) {
        const child: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
        if (is<Construct<Use>>(child)) {
            const slot = frame.homes.local(child.receiver);
            const current: borrow<Expression> = frame.routine.expressions[operand];
            const binding = source.body.binding(child.receiver);
            if (
                (!is<Reference>(current) || current.constant || current.slot !== slot) &&
                source.layout.shapes.selected.facts.hasDuty(binding.type)
            ) {
                frame.emit(new Declare(slot, operand, false));
                frame.type = frame.routine.variables[slot].type;
                operand = frame.add(new Reference(slot));
            }
        }
    }
    const at = eventAt(source.body, use.observe);
    const evaluated = is<Observe>(at.phase) ? protectedValue(frame, source, at, operand, "") : operand;
    const observed = observe(frame, source, use, evaluated);
    const result =
        frame.routine.expressionTypes[observed].keyword === "void" ? observed : save(frame, source, use, observed);
    const producer: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    const atCall = is<Call<Use, Invocation>>(producer) && samePoint(use.observe, producer.invoke);
    if (atCall && saved !== null) {
        frame.performed = result;
    }
    const completes = !atCall && completedAt(source, use.observe);
    let observedValue = result;
    if (completes) {
        const prefix = frame.routine.child();
        frame.routine.enter(prefix);
        completeAt(frame, source, use.observe);
        frame.routine.leave();
        if (frame.routine.blocks[prefix].nodes.len() !== 0) {
            if (use.save === null && use.mode.owned() && frame.routine.expressionTypes[result].keyword !== "void") {
                observedValue = frame.keep(result);
            }
            frame.routine.appendPrefix(prefix);
        }
    }
    frame.type = outer;
    const conversion = use.convert;
    if (conversion !== null) {
        const valueAt = eventAt(source.body, conversion);
        const converted = protectedValue(frame, source, valueAt, observedValue, "");
        return finishValue(frame, source, conversion, converted, "");
    }
    return observedValue;
}

export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): uint32 {
    const value = constantOperand(source.layout.shapes, node.constant);
    if (value === null) {
        throw new Error("Unrepresentable selected literal");
    }
    const literal = frame.add(move(value));
    return finishValue(frame, source, node.install, literal, "");
}

export function writeRead(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Read): uint32 {
    const root = node.root;
    if (is<BindingRef>(root)) {
        const index = frame.homes.local(root);
        frame.type = frame.routine.variables[index].type;
        return frame.add(new Reference(index));
    }
    let value = new Reference(source.program.constant(root).value.position);
    value.constant = true;
    return frame.add(move(value));
}

export function writeProjection(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Projection<Use>,
    writable: boolean,
): uint32 {
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    const base = writeReceiver(frame, source, node.base, writable || node.base.mode.mutable(), is<ThroughLoan>(part));
    let receiver = base;
    if (frame.routine.expressionTypes[base].address && is<Field | SharedField | ArmValue | Element<Use>>(part)) {
        const outer = frame.type;
        frame.type = frame.routine.expressionTypes[base];
        frame.type.address = false;
        receiver = frame.add(new Syntax(["", ".Value"], [base]));
        frame.type = outer;
    }
    if (is<Field>(part)) {
        const owner = source.body.expression(node.base.expression).type;
        if (!node.base.mode.owned()) {
            frame.requests.required.requireField(owner.position, part.position);
        }
        const field = fieldAt(source.program, owner, part.position);
        const storage = fieldStorage(source.layout, field);
        frame.type = storage;
        const value = fieldOf(frame, receiver, part.position);
        const result = source.body.expression(id).type;
        if (field.type.position !== result.position && tagged(source.program, result)) {
            return deliverValue(frame, source, field.type, result, value);
        }
        return value;
    }
    if (is<Element<Use>>(part)) {
        const index = writeUse(frame, source, part.selector);
        const event = eventAt(source.body, part.bounds);
        const check: borrow<Fault | BoundCheck | null> = event.check;
        if (is<BoundCheck>(check) && !is<Proven>(check.policy) && (source.layout.test || !is<TestOnly>(check.policy))) {
            const length = is<MeasuredLength>(check.length)
                ? measured(frame, source, check.length, receiver)
                : extentOf(frame, receiver);
            checkBound(frame, source, event, index, length);
        } else {
            nativeAt(frame, source, event, signalFailed);
        }
        return elementOf(frame, receiver, index, false, writable);
    }
    if (is<SharedField>(part)) {
        return sharedField(frame, source, receiver, part);
    }
    if (is<ArmValue>(part)) {
        return armOf(frame, source, receiver, part.type);
    }
    return receiver;
}

export function writeTypeTest(frame: mut<Frame>, source: Source, id: ExpressionRef, node: TypeTest<Use>): uint32 {
    const value = writeUse(frame, source, node.value);
    const ready = finishValue(frame, source, node.value.handoff, value, "");
    return test(frame, source, node, ready);
}

export function writeCast(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Cast<Use>): uint32 {
    const loan =
        node.delivery !== null &&
        !node.value.mode.owned() &&
        !armType(source.layout.shapes, source.body.expression(node.value.expression).type).view;
    const value = loan ? writeStoredLoan(frame, source, node.value) : writeUse(frame, source, node.value);
    if (node.numeric !== null) {
        const converted = conversion(frame, source, node, value);
        const checked = protectedValue(frame, source, eventAt(source.body, node.value.handoff), converted, "");
        return finishValue(frame, source, node.value.handoff, checked, "");
    }
    if (node.delivery !== null) {
        return view(frame, source, node, value);
    }
    return widenValue(frame, source, node, value, source.body.expression(id).type);
}

export function writeScalar(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Scalar<Use>): uint32 {
    const left = writeUse(frame, source, node.left);
    const right: borrow<Use | null> = node.right;
    const value = right === null ? null : writeUse(frame, source, right);
    const computed = binaryNumber(frame, source, node, left, value);
    const checked = protectedValue(frame, source, eventAt(source.body, node.compute), computed, "");
    return finishValue(frame, source, node.compute, checked, "");
}

export function writeNegate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Negate<Use>): uint32 {
    const value = writeUse(frame, source, node.value);
    return unaryNumber(frame, source, node, value);
}

export function writeCompare(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Compare<Use>): uint32 {
    const left = writeUse(frame, source, node.left);
    const right = writeUse(frame, source, node.right);
    const relation = node.relation;
    const op = relation.same(relationEqual)
        ? "=="
        : relation.same(relationNotEqual)
          ? "!="
          : relation.same(relationLess)
            ? "<"
            : relation.same(relationGreater)
              ? ">"
              : relation.same(relationLessEqual)
                ? "<="
                : ">=";
    let value = new Binary(new Child(left), op, new Child(right), null);
    const subject = node.subject;
    if (is<PlainSubject>(subject)) {
        value.text = subject.same(compareText);
        value.pointerIdentity = subject.same(compareIdentity);
    } else {
        value.floating = floating(subject);
    }
    return frame.add(move(value));
}

export function writePrefix(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Prefix<Use>): uint32 {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const effect = rowAt(node.effects, i);
        const value = writeUse(frame, source, effect);
        if (!eventAt(source.body, effect.observe).reachable) {
            return value;
        }
        discard(frame, value);
    }
    return writeUse(frame, source, node.result);
}

export function writeConditional(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
    writable: boolean,
): uint32 {
    const condition = writeUse(frame, source, node.test);
    const stored = frame.storedResult && !node.yes.mode.owned() && !node.no.mode.owned();
    const target = stored ? null : source.body.expression(id).type;
    const statement = frame.type.keyword === "void";
    if (!source.body.expression(node.no.expression).reachable) {
        discard(frame, condition);
        return armResult(frame, source, node.yes, node.installs.yes, target);
    }
    if (!source.body.expression(node.yes.expression).reachable) {
        discard(frame, condition);
        return armResult(frame, source, node.no, node.installs.no, target);
    }
    const yesNever = !eventAt(source.body, node.yes.observe).reachable;
    const noNever = !eventAt(source.body, node.no.observe).reachable;
    if (yesNever || noNever) {
        const test = yesNever ? condition : frame.add(new Syntax(["!(", ")"], [condition]));
        const stopped = frame.routine.child();
        frame.routine.enter(stopped);
        const op = yesNever ? writeUse(frame, source, node.yes) : writeUse(frame, source, node.no);
        finishNever(frame, op);
        frame.routine.leave();
        frame.emit(new If(test, stopped, null));
        if (yesNever && noNever) {
            return writeUse(frame, source, node.no);
        }
        return yesNever
            ? armResult(frame, source, node.no, node.installs.no, target)
            : armResult(frame, source, node.yes, node.installs.yes, target);
    }
    const yes = frame.routine.child();
    frame.routine.enter(yes);
    const first = armResult(frame, source, node.yes, node.installs.yes, target);
    if (statement) {
        discard(frame, first);
    }
    frame.routine.leave();
    const no = frame.routine.child();
    frame.routine.enter(no);
    const second = armResult(frame, source, node.no, node.installs.no, target);
    if (statement) {
        discard(frame, second);
    }
    frame.routine.leave();
    if (statement) {
        frame.emit(new If(condition, yes, no));
        const done = frame.add(new DefaultValue());
        frame.performed = done;
        return done;
    }
    if (stored) {
        frame.type = frame.routine.expressionTypes[first];
    }
    if (frame.routine.blocks[yes].nodes.len() === 0 && frame.routine.blocks[no].nodes.len() === 0) {
        let choice = new NativeConditional(condition, first, second);
        choice.byRef =
            !stored &&
            (writable ||
                (addressable(source, node.yes) &&
                    addressable(source, node.no) &&
                    !frame.type.union &&
                    !frame.type.view));
        return frame.add(move(choice));
    }
    const type = frame.type;
    const temp = frame.temporary(type, "choice");
    frame.emit(new Declare(temp, null, false));
    const result = frame.add(new Reference(temp));
    frame.routine.enter(yes);
    frame.emit(new Assign(result, first, "="));
    frame.routine.leave();
    frame.routine.enter(no);
    frame.emit(new Assign(result, second, "="));
    frame.routine.leave();
    frame.emit(new If(condition, yes, no));
    return result;
}

export function writeShortCircuit(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): uint32 {
    const left = writeUse(frame, source, node.left);
    if (!source.body.expression(node.right.expression).reachable) {
        const point = node.decisive ? node.installs.yes : node.installs.no;
        return finishValue(frame, source, point, left, "");
    }
    return lazy(frame, source, left, node);
}

export function writeCoalesce(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Coalesce<Use>): uint32 {
    return coalesce(frame, source, node, source.body.expression(id).type);
}

export function writeConstruct(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    const slot = frame.homes.local(node.receiver);
    frame.type = frame.routine.variables[slot].type;
    let values: uint32[] = [];
    const binding = source.body.binding(node.receiver);
    const restricted = source.layout.shapes.selected.facts.hasDuty(binding.type);
    let incremental = frame.type.indirect || (binding.storage.partial && restricted);
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldGroup<Use>>(part)) {
            incremental = true;
        } else {
            const at = eventAt(source.body, part.install);
            if (
                !at.reachable ||
                at.check !== null ||
                completedAt(source, part.install) ||
                (is<AppendRange<Use>>(part) && frame.type.listForm.isEmpty())
            ) {
                incremental = true;
            }
        }
    }
    if (incremental) {
        const empty = beginAggregate(frame, source, node);
        frame.emit(new Declare(slot, empty, false));
    }
    const receiver = frame.add(new Reference(slot));
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            const value = initialValue(frame, source, part, node.receiver);
            if (!eventAt(source.body, part.value.observe).reachable) {
                return value;
            }
            if (incremental) {
                installField(frame, source, part, node.receiver, value);
            } else {
                values.push(value);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = writeUse(frame, source, part.source);
            if (!eventAt(source.body, part.source.observe).reachable) {
                return value;
            }
            if (incremental) {
                appendRange(frame, source, part, value, slot);
            } else {
                values.push(value);
            }
        } else {
            const value = writeUse(frame, source, part.source);
            if (!eventAt(source.body, part.source.observe).reachable) {
                return value;
            }
            installGroup(frame, source, part, node.receiver, value);
        }
    }
    const result = incremental ? receiver : array(frame, source, node, values);
    completeAt(frame, source, node.complete);
    return result;
}

export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): uint32 {
    const result = zeroArray(source.layout.shapes, source.body.expression(id).type);
    if (result === null) {
        throw new Error("Zero fill requires a closed array");
    }
    return frame.add(move(result));
}

export function writeInterpolate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Interpolate<Use>): uint32 {
    let values: uint32[] = [];
    let held: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const prefix = frame.routine.child();
        frame.routine.enter(prefix);
        const piece = writeUse(frame, source, rowAt(node.parts, i));
        frame.routine.leave();
        if (frame.routine.blocks[prefix].nodes.len() !== 0) {
            while (held < i) {
                values[held] = frame.keep(values[held]);
                held += 1;
            }
            frame.routine.appendPrefix(prefix);
        }
        if (!eventAt(source.body, rowAt(node.parts, i).observe).reachable) {
            while (held < i) {
                discard(frame, values[held]);
                held += 1;
            }
            return piece;
        }
        values.push(piece);
    }
    return joinText(frame, source, node, values);
}

export function writeFunctionValue(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    const value = environment(frame, source, node, forward);
    return finishValue(frame, source, node.complete, value, "");
}

export function writeCall(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    kernel: Forward | Submissions | null,
): uint32 {
    let values: uint32[] = [];
    const callee: borrow<Use | null> = node.callee;
    const receiver: borrow<Use | null> = node.receiver;
    const interrupted = !eventAt(source.body, node.invoke).reachable;
    if (callee !== null) {
        const value = writeUse(frame, source, callee);
        if (!eventAt(source.body, callee.observe).reachable) {
            return value;
        }
        if (interrupted) {
            discard(frame, value);
        } else {
            values.push(value);
        }
    }
    if (receiver !== null) {
        const value = callReceiver(frame, source, node, receiver);
        if (!eventAt(source.body, receiver.observe).reachable) {
            return value;
        }
        if (interrupted) {
            discard(frame, value);
        } else {
            values.push(value);
        }
    }
    for (let i: uint32 = 0; i < rowCount(node.inputs); i += 1) {
        const value = writeArgument(frame, source, node, i);
        if (!eventAt(source.body, rowAt(node.inputs, i).observe).reachable) {
            return value;
        }
        if (interrupted) {
            discard(frame, value);
        } else {
            values.push(value);
        }
    }
    handoff(frame, source, node, values);
    return invoke(frame, source, node, values, kernel);
}

export function writeStart(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Start<Use>): uint32 {
    const task = writeUse(frame, source, node.task);
    if (!node.background) {
        return task;
    }
    const report = source.layout.shapes.selected.facts.driver.report;
    if (report === null) {
        throw new Error("Missing report for a background statement");
    }
    const held = frame.keep(task);
    const body = frame.routine.child();
    frame.routine.enter(body);
    const operation = frame.add(new TaskStart(held));
    frame.emit(new Evaluate(operation));
    frame.routine.leave();
    const handler = frame.routine.child();
    frame.routine.enter(handler);
    const fault = frame.temporary(new Type("global::Tsonic.Runtime.Fault"), "failure");
    const method = source.layout.shapes.selected.facts.bodies.instance(report);
    let call = new Invoke(method, source.layout.shapes.selected.facts.needsExecutor(method));
    call.arguments.push(new Reference(fault));
    call.arguments.push(new Child(frame.add(new Syntax(["true"], []))));
    call.modes.push("");
    call.modes.push("");
    const notify = frame.add(move(call));
    frame.emit(new Evaluate(notify));
    frame.routine.leave();
    frame.emit(new Try(body, fault, handler, null));
    frame.performed = operation;
    return operation;
}

export function writeWait(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Wait<Use, Suspension>): uint32 {
    const value = writeUse(frame, source, node.task);
    const task = finishValue(frame, source, node.task.handoff, value, "");
    return suspend(frame, source, node.waiting, task, true);
}

function lazy(frame: mut<Frame>, source: Source, left: uint32, node: ShortCircuit<Use>): uint32 {
    const use: borrow<Use> = node.right;
    const operator = node.decisive ? "||" : "&&";
    const block = frame.routine.child();
    frame.routine.enter(block);
    const right = writeUse(frame, source, use);
    const terminal = !eventAt(source.body, use.observe).reachable;
    let value = right;
    if (terminal) {
        finishNever(frame, right);
    } else {
        const point = node.decisive ? node.installs.no : node.installs.yes;
        value = finishValue(frame, source, point, right, "");
    }
    frame.routine.leave();
    const skip = frame.routine.child();
    frame.routine.enter(skip);
    const decisive = node.decisive ? node.installs.yes : node.installs.no;
    if (decisive !== null) {
        completeAt(frame, source, decisive);
    }
    frame.routine.leave();
    const simple = frame.routine.blocks[skip].nodes.len() === 0;
    if (simple && frame.routine.blocks[block].nodes.len() === 0) {
        return frame.add(new Binary(new Child(left), operator, new Child(value), null));
    }
    const result = frame.keep(left);
    const condition = node.decisive ? frame.add(new Syntax(["!", ""], [result])) : result;
    if (!terminal) {
        frame.routine.enter(block);
        frame.emit(new Assign(result, value, "="));
        frame.routine.leave();
    }
    frame.emit(new If(condition, block, simple ? null : skip));
    return result;
}

function armResult(frame: mut<Frame>, source: Source, use: Use, point: Point | null, target: TypeId | null): uint32 {
    const value = target === null ? writeStoredLoan(frame, source, use) : writeInto(frame, source, use, target);
    const reference = target !== null && use.mode.mutable() && !frame.type.view ? "ref " : "";
    return finishValue(frame, source, point, value, reference);
}

export function writeInto(frame: mut<Frame>, source: Source, use: Use, target: TypeId): uint32 {
    const value = writeUse(frame, source, use);
    if (!eventAt(source.body, use.observe).reachable) {
        return value;
    }
    const saved = use.save;
    const from =
        saved !== null && frame.routine.expressionTypes[value].union
            ? source.body.binding(saved).type
            : source.body.expression(use.expression).type;
    return deliverValue(frame, source, from, target, value);
}

export function writeArgument(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, index: uint32): uint32 {
    const use = rowAt(node.inputs, index);
    const signature = node.target.signature;
    const target: borrow<Target> = node.target.target;
    if (is<MachineTarget>(target)) {
        if (index === 1 && is<ReplaceValue>(target.operation)) {
            return writeInto(frame, source, use, target.type);
        }
        return writeUse(frame, source, use);
    }
    const type = is<CallSignature>(signature)
        ? source.program.input(source.program.at(signature.inputs, signature.receiver ? index + 1 : index)).type
        : source.program.types.parameterType(signature, index);
    const callee: borrow<Use | null> = node.callee;
    let direct = false;
    if (callee !== null) {
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(
            callee.expression,
        ).kind;
        if (is<Read>(kind) && is<BindingRef>(kind.root)) {
            direct = source.body.binding(kind.root).storage.directCallOnly;
        }
    }
    const formalTarget = is<Callable>(target)
        ? direct
            ? target.known
            : null
        : is<Id<InstanceKey> | Id<ClosureKey>>(target)
          ? target
          : null;
    if (is<Id<InstanceKey> | Id<ClosureKey>>(formalTarget)) {
        const selection: borrow<Selection> = source.layout.shapes.selected;
        const number = is<Id<InstanceKey>>(formalTarget)
            ? selection.facts.bodies.instance(formalTarget)
            : selection.facts.bodies.closure(formalTarget);
        const body = selection.body(number, new Host());
        const id = rowAt(body.signature.parameters, index);
        const input = body.binding(id);
        const formal = listHome(source.layout, input, armType(source.layout.shapes, type));
        if (storedInput(body, id, formal)) {
            return writeStoredLoan(frame, source, use);
        }
        if (!use.mode.owned() && formal.view) {
            const original = writeUse(frame, source, use);
            return frame.routine.expressionTypes[original].block ? sliceOf(frame, original) : original;
        }
    }
    if (use.mode.owned()) {
        return writeInto(frame, source, use, type);
    }
    const value = writeUse(frame, source, use);
    if (use.mode.read() && tagged(source.program, type)) {
        return unionRead(frame, source, use, value);
    }
    const native = frame.routine.expressionTypes[value];
    if (
        use.save === null &&
        use.mode.read() &&
        is<CopyValue>(use.access) &&
        use.place !== null &&
        !native.scalar &&
        !native.view &&
        !native.borrowed &&
        !(native.storage() && native.copyMethod())
    ) {
        return frame.keep(value);
    }
    return value;
}

export function writeStoredLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const value = writeReceiver(frame, source, use, use.mode.mutable(), true);
    const native = frame.routine.expressionTypes[value];
    if (native.address) {
        return value;
    }
    const outer = frame.type;
    frame.type = native;
    frame.type.address = true;
    frame.requests.runtime.addresses = true;
    const row: borrow<Expression> = frame.routine.expressions[value];
    const named = is<Reference>(row);
    const whole: borrow<Location | null> = use.wholeBacking;
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    let temporary = is<Construct<Use> | Fill | Literal | FunctionValue<Use>>(kind);
    if (is<Call<Use, Invocation>>(kind)) {
        const signature = kind.target.signature;
        temporary = use.place === null && is<CallSignature>(signature) && signature.content.owned();
    }
    let independent = false;
    if (is<Reference>(row) && !row.constant && native.scalar && use.mode.read()) {
        const input = frame.routine.variables[row.slot];
        independent = !input.localStorage && input.mode.isEmpty() && input.backing.isEmpty();
    }
    if (independent || is<CopyValue>(use.access) || (whole === null && !named && temporary)) {
        const initial = frame.add(new Syntax(["global::Tsonic.Runtime.Loan.Snapshot(", ")"], [value]));
        frame.type = outer;
        return initial;
    }
    let selected = value;
    if (
        is<Call<Use, Invocation>>(kind) &&
        !named &&
        (whole !== null || (rowCount(use.support) === 1 && rowAt(use.support, 0).reborrow))
    ) {
        discard(frame, value);
    }
    if (whole !== null) {
        selected = location(frame, source, whole);
    } else if (rowCount(use.support) === 1 && rowAt(use.support, 0).reborrow) {
        selected = location(frame, source, rowAt(use.support, 0).backing);
    } else if (use.place === null && !named) {
        frame.type = native;
        selected = frame.keep(value);
    }
    const place: borrow<Location | null> = use.place;
    if (whole !== null && is<BindingRef>(whole.root)) {
        const home = frame.homes.local(whole.root);
        stableHome(frame, home);
    } else if (rowCount(use.support) === 1 && rowAt(use.support, 0).reborrow) {
        const root = rowAt(use.support, 0).backing.root;
        if (is<BindingRef>(root)) {
            const home = frame.homes.local(root);
            stableHome(frame, home);
        }
    } else if (place !== null && is<BindingRef>(place.root)) {
        const home = frame.homes.local(place.root);
        stableHome(frame, home);
    }
    frame.type = native;
    frame.type.address = true;
    if (frame.routine.expressionTypes[selected].address) {
        frame.type = outer;
        return selected;
    }
    const item: borrow<Expression> = frame.routine.expressions[selected];
    if (is<Reference>(item) && !item.constant) {
        const slot: uint32 = item.slot;
        stableHome(frame, slot);
        const backing = frame.routine.variables[slot].backing;
        if (!backing.isEmpty()) {
            const loan = frame.add(new Syntax([backing], []));
            frame.type = outer;
            return loan;
        }
    }
    const result = frame.add(new Syntax(["global::Tsonic.Runtime.Loan.Of(() => ref ", ")"], [selected]));
    frame.type = outer;
    return result;
}

export function stableHome(frame: mut<Frame>, slot: uint32): void {
    const local = frame.routine.variables[slot];
    if (
        !local.localStorage ||
        !local.backing.isEmpty() ||
        !local.mode.isEmpty() ||
        local.type.address ||
        local.type.stackOnly ||
        local.type.view
    ) {
        return;
    }
    const backing = distinct(local.name, frame.routine.taken);
    frame.routine.variables[slot].backing = backing;
}

export function finishNever(frame: mut<Frame>, value: uint32): void {
    discard(frame, value);
    const unreachable = frame.add(new Syntax(["new global::System.Diagnostics.UnreachableException()"], []));
    frame.emit(new Raise(unreachable));
}

function callReceiver(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, use: Use): uint32 {
    const target: borrow<Target> = node.target.target;
    if (is<Id<InstanceKey>>(target)) {
        const selection: borrow<Selection> = source.layout.shapes.selected;
        const body = selection.body(selection.facts.bodies.instance(target), new Host());
        const receiver = body.signature.receiver;
        if (receiver !== null) {
            const input = body.binding(receiver);
            if (storedInput(body, receiver, armType(source.layout.shapes, input.type))) {
                return writeStoredLoan(frame, source, use);
            }
        }
    }
    return writeUse(frame, source, use);
}
