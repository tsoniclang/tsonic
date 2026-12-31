import { type Frame, callOnly, discard, finishNever, loaded, mark } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type ExpressionRef, BindingRef, type Point } from "@core/bodies/structure";
import {
    DefaultValue,
    Reference,
    Syntax,
    Binary,
    Child,
    Conditional as NativeConditional,
    TaskStart,
    Invoke,
    Environment,
    type Expression,
} from "../../tree/expression.js";
import { kindNever, floating } from "@types/domains/domains";
import { Type } from "../../tree/type.js";
import { armType } from "../../layout/shape.js";
import {
    type ExpressionKind,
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
    Field,
    SharedField,
    ArmValue,
    Element,
    type ThroughLoan,
    FieldGroup,
    AppendRange,
    Initializer,
} from "@core/bodies/expressions";
import {
    type Use,
    type Suspension,
    BoundCheck,
    Proven,
    TestOnly,
    MeasuredLength,
    Lend,
    SelectOnly,
} from "@program/targets/control/events";
import {
    type Invocation,
    Forward,
    type Submissions,
    signalFailed,
    type Target,
    Callable,
    DispatchSlot,
    Host,
} from "@program/targets/control/bodies";
import { completeAt, completedAt } from "../cleanup/entries.js";
import {
    finishValue,
    finishObservation,
    measured,
    checkBound,
    protectedValue,
    handoff,
    invoke,
    argumentBody,
} from "./calls.js";
import { dispatchKey } from "../../layout/view.js";
import { retainedLoan, storedInput } from "../../layout/loan.js";
import { constantOperand, zeroArray } from "../values/constant.js";
import { fieldAt } from "../../layout/class.js";
import { fieldStorage } from "../types/struct.js";
import { fieldOf, sharedField, armOf } from "../values/place.js";
import { tagged, absence, sameStruct } from "../../layout/union.js";
import { deliverValue, test, widenValue, unionRead } from "../values/union.js";
import { eventAt, nativeAt } from "../frame/events.js";
import {
    type Fault,
    relationEqual,
    relationNotEqual,
    relationLess,
    relationGreater,
    relationLessEqual,
    type PlainSubject,
    compareText,
    compareIdentity,
} from "@types/domains/operators";
import { extentOf, elementOf, beginAggregate, array, sliceOf } from "../values/array.js";
import { conversion, binaryNumber, unaryNumber } from "../values/number.js";
import { view } from "../values/view.js";
import { rowCount, rowAt } from "@platform/list";
import { If, Declare, Assign, Evaluate, Try, Return } from "../../tree/statement.js";
import { addressable, requireLocation, storedLocation, inputPlace } from "./places.js";
import { installField, appendRange, stageGroup, groupValue } from "./construction.js";
import { joinText } from "../values/text.js";
import { growsList, growsText, growText } from "../values/growth.js";
import { suspend } from "../suspension/resume.js";
import type { TypeId } from "@types/rows/type-rows";
import { MachineTarget } from "@core/operations/machine";
import { CallSignature } from "@core/storage/signature";
import type { Selection } from "@program/targets/control/select";
import { listHome, bindingSlot } from "../frame/bindings.js";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import type { BodyList } from "@program/rows/body-list";
import { captureHome } from "../types/environment.js";

export function writeExpression(frame: mut<Frame>, source: Source, id: ExpressionRef, writable: boolean): uint32 {
    const entry = source.body.expression(id);
    if (!entry.reachable) {
        return frame.add(new DefaultValue());
    }
    const previous = frame.line;
    const site = frame.site;
    frame.site = entry.site;
    const outer = frame.type;
    frame.line = mark(source, entry.site);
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
        value = writeCall(frame, source, id, node);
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
    const value = writeTarget(frame, source, use, writable, stored);
    if (is<Lend | SelectOnly>(use.access) && (writable || !frame.routine.expressionTypes[value].scalar)) {
        requireLocation(frame, source, use);
    }
    return value;
}

// The place of a store is only assigned, so a CLR property serves it as well as a field.
export function writeTarget(frame: mut<Frame>, source: Source, use: Use, writable: boolean, stored: boolean): uint32 {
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
    return finishObservation(frame, source, use, value, stored);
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
    const receiver = is<Field | SharedField | ArmValue | Element<Use>>(part) ? loaded(frame, base) : base;
    if (is<Field>(part)) {
        const owner = source.body.expression(node.base.expression).type;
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
        callOnly(frame, receiver);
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
    let value = new Binary(new Child(left), op, new Child(right), null, false);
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
    // Both sides of a list belong to one storage group, so the join has their form.
    if (stored || !frame.routine.expressionTypes[first].listForm.isEmpty()) {
        frame.type = frame.routine.expressionTypes[first];
    }
    const places =
        !stored &&
        (writable ||
            (addressable(source, node.yes) && addressable(source, node.no) && !frame.type.union && !frame.type.view));
    if (frame.routine.blocks[yes].nodes.len() === 0 && frame.routine.blocks[no].nodes.len() === 0) {
        let choice = new NativeConditional(condition, first, second);
        choice.byRef = places;
        return frame.add(move(choice));
    }
    if (places && frame.returnPlace !== null && frame.returnPlace === id.position) {
        // Each reference stays within the arm that evaluated its owner.
        frame.routine.enter(yes);
        frame.emit(new Return(first, true));
        frame.routine.leave();
        frame.routine.enter(no);
        frame.emit(new Return(second, true));
        frame.routine.leave();
        frame.emit(new If(condition, yes, no));
        frame.returnPlace = null;
        return frame.add(new DefaultValue());
    }
    if (places && !writable && node.yes.mode.read() && node.no.mode.read()) {
        const type = frame.type;
        const element = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
        frame.type = new Type(`global::Tsonic.Runtime.Ref<${element}>`);
        frame.type.stackOnly = true;
        frame.requests.runtime.readJoin = true;
        const slot = frame.temporary(frame.type, "choice");
        frame.routine.variables[slot].scoped = true;
        frame.emit(new Declare(slot, null, false));
        const local = frame.add(new Reference(slot));
        frame.routine.enter(yes);
        const a = frame.add(new Syntax(["new(in ", ")"], [first]));
        frame.emit(new Assign(local, a, "="));
        frame.routine.leave();
        frame.routine.enter(no);
        const b = frame.add(new Syntax(["new(in ", ")"], [second]));
        frame.emit(new Assign(local, b, "="));
        frame.routine.leave();
        frame.emit(new If(condition, yes, no));
        frame.type = type;
        return frame.add(new Syntax(["", ".At"], [local]));
    }
    const result = chosen(frame, yes, first, no, second);
    frame.emit(new If(condition, yes, no));
    return result;
}

// Both sides give their value to one local of the current type.
function chosen(frame: mut<Frame>, yes: uint32, first: uint32, no: uint32, second: uint32): uint32 {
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
    const grows = growsList(frame, source, id, node);
    incremental = incremental || grows;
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
            if (grows && i === 0) {
                completeAt(frame, source, part.install);
            } else if (incremental) {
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
    frame.grown = grows;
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
    return growsText(frame, source, node)
        ? growText(frame, source, node, values)
        : joinText(frame, source, node, values, 0);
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

export function writeCall(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Call<Use, Invocation>): uint32 {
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
    return invoke(frame, source, node, values, id);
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
        return frame.add(new Binary(new Child(left), operator, new Child(value), null, false));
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
    // Both branches of a borrowed union must supply the same descriptor, even if one is narrowed.
    const value =
        target !== null
            ? writeInto(frame, source, use, target)
            : frame.type.union && use.mode.read()
              ? writeUnionLoan(frame, source, use)
              : writeStoredLoan(frame, source, use);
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
        const destination = target.storedInput(source.program.types, index);
        return destination === null ? writeUse(frame, source, use) : writeInto(frame, source, use, destination);
    }
    // A function with a receiver can take it as its first ordinary input. The body names it apart from its parameters.
    const receives = is<CallSignature>(signature) && signature.receiver;
    const listed = receives && node.receiver === null;
    const type = is<CallSignature>(signature)
        ? source.program.input(source.program.at(signature.inputs, receives && !listed ? index + 1 : index)).type
        : source.program.types.parameterType(signature, index);
    const number = argumentBody(source, node);
    if (number !== null) {
        const selection: borrow<Selection> = source.layout.shapes.selected;
        const body = selection.body(number, new Host());
        const receiver = body.signature.receiver;
        const id =
            listed && index === 0 && receiver !== null
                ? receiver
                : rowAt(body.signature.parameters, listed ? index - 1 : index);
        const input = body.binding(id);
        const formal = listHome(source.layout, input, armType(source.layout.shapes, type));
        if (storedInput(body, id, formal)) {
            return writeStoredLoan(frame, source, use);
        }
        if (!use.mode.owned() && formal.view) {
            const original = writeUse(frame, source, use);
            if (formal.stackOnly) {
                callOnly(frame, original);
            }
            return frame.routine.expressionTypes[original].block ? sliceOf(frame, original) : original;
        }
    } else if (!use.mode.owned() && is<Callable | DispatchSlot>(target)) {
        const binding: borrow<Use | null> = is<DispatchSlot>(target) ? node.receiver : node.callee;
        if (binding !== null) {
            const identity = source.body.expression(binding.expression).type.position;
            const key = dispatchKey(identity, is<DispatchSlot>(target) ? target.position : null);
            if (source.layout.locations.containsKey(key) && source.layout.locations[key].contains(index)) {
                return writeStoredLoan(frame, source, use);
            }
        }
    }
    if (use.mode.owned()) {
        return writeInto(frame, source, use, type);
    }
    const value = writeUse(frame, source, use);
    return inputPlace(frame, source, use, type, value);
}

export function writeStoredLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const value = writeReceiver(frame, source, use, use.mode.mutable(), true);
    return storedLocation(frame, source, use, value);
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

export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    stageGroup(frame, group, value);
    for (let i: uint32 = 0; i < rowCount(group.fields); i += 1) {
        const item = rowAt(group.fields, i);
        const staged = groupValue(frame, source, group, item, receiver);
        const expression = staged === null ? initialValue(frame, source, item, receiver) : staged;
        installField(frame, source, item, receiver, expression);
    }
}

export function initialValue(frame: mut<Frame>, source: Source, item: Initializer<Use>, receiver: BindingRef): uint32 {
    const owner = source.body.binding(receiver).type;
    const fields = source.program.fieldsOf(owner);
    if (fields === null) {
        const type = source.program.types.argument(owner, 0);
        return writeInto(frame, source, item.value, type);
    }
    const field = fieldAt(source.program, owner, item.position);
    if (field.content.owned()) {
        return writeInto(frame, source, item.value, field.type);
    }
    const storage = fieldStorage(source.layout, field);
    if (storage.address) {
        return writeStoredLoan(frame, source, item.value);
    }
    const value = writeUse(frame, source, item.value);
    return storage.keyword === "global::Tsonic.Runtime.UnionLoan"
        ? unionRead(frame, source, item.value, value)
        : deliverValue(frame, source, source.body.expression(item.value.expression).type, field.type, value);
}

export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    const id = node.functionId;
    const bodies: borrow<BodyList> = source.layout.shapes.selected.facts.bodies;
    const method =
        forward !== null
            ? forward.number
            : is<Id<ClosureKey>>(id)
              ? bodies.closure(id)
              : is<Id<InstanceKey>>(id)
                ? bodies.instance(id)
                : id.position;
    let result = new Environment(method);
    if (rowCount(node.captures) === 0) {
        return frame.add(move(result));
    }
    const nested = source.layout.shapes.selected.body(method, new Host());
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const binding = nested.binding(rowAt(nested.signature.captures, i));
        const formal = bindingSlot(source.layout, binding, armType(source.layout.shapes, binding.type));
        const use = rowAt(node.captures, i);
        let value: uint32;
        if (!formal.mode.isEmpty()) {
            value = writeStoredLoan(frame, source, use);
        } else {
            const observed = writeUse(frame, source, use);
            value =
                formal.type.keyword === "global::Tsonic.Runtime.UnionLoan"
                    ? unionRead(frame, source, use, observed)
                    : observed;
        }
        const home = captureHome(frame, value);
        result.captures.push(home);
    }
    return frame.add(move(result));
}

export function coalesce(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    const left: borrow<Use> = node.left;
    const fallback: borrow<Use> = node.fallback;
    const acquire = node.acquire;
    if (left.mode.mutable() && fallback.mode.mutable()) {
        return coalescePlace(frame, source, node, result);
    }
    const first = writeUse(frame, source, left);
    const original = source.body.expression(left.expression).type;
    if (absence(source.program, original)) {
        discard(frame, first);
        const right = writeInto(frame, source, fallback, result);
        return finishValue(frame, source, node.installs.no, right, "");
    }
    if (!tagged(source.program, original)) {
        if (acquire !== null) {
            const resultValue = left.save === null ? frame.keep(first) : first;
            completeAt(frame, source, acquire);
            return finishValue(frame, source, node.installs.yes, resultValue, "");
        }
        return finishValue(frame, source, node.installs.yes, first, "");
    }
    const outputType = frame.type;
    frame.type = frame.routine.expressionTypes[first];
    const held = left.save === null ? frame.keep(first) : first;
    frame.type = outputType;
    const condition = frame.add(new Syntax(["", ".Tag == 0U"], [held]));
    const empty = frame.routine.child();
    const present = frame.routine.child();
    frame.routine.enter(empty);
    const stopped = source.program.types.kind(source.body.expression(fallback.expression).type).same(kindNever);
    const borrowed = left.mode.read() && fallback.mode.read() && tagged(source.program, result);
    let right = stopped
        ? writeUse(frame, source, fallback)
        : borrowed
          ? writeUnionLoan(frame, source, fallback)
          : writeInto(frame, source, fallback, result);
    if (stopped) {
        finishNever(frame, right);
    } else {
        right = finishValue(frame, source, node.installs.no, right, "");
        if (outputType.keyword === "void") {
            discard(frame, right);
        }
    }
    frame.routine.leave();
    frame.routine.enter(present);
    if (acquire !== null) {
        completeAt(frame, source, acquire);
    }
    if (outputType.keyword === "void") {
        const done = frame.add(new DefaultValue());
        const install = node.installs.yes;
        if (install !== null) {
            completeAt(frame, source, install);
        }
        frame.routine.leave();
        if (stopped) {
            frame.emit(new If(condition, empty, null));
            frame.routine.appendPrefix(present);
        } else {
            frame.emit(new If(condition, empty, frame.routine.blocks[present].nodes.len() === 0 ? null : present));
        }
        frame.performed = done;
        return done;
    }
    const extracted = borrowed
        ? unionRead(frame, source, left, held)
        : tagged(source.program, result)
          ? deliverValue(frame, source, original, result, held)
          : armOf(frame, source, held, result);
    const live = finishValue(frame, source, node.installs.yes, extracted, "");
    frame.routine.leave();
    const liveType = frame.routine.expressionTypes[live];
    const descriptors =
        liveType.keyword === "global::Tsonic.Runtime.UnionLoan" &&
        (stopped || frame.routine.expressionTypes[right].keyword === liveType.keyword);
    const target = descriptors || !liveType.listForm.isEmpty() ? liveType : outputType;
    frame.type = target;
    if (stopped) {
        frame.emit(new If(condition, empty, null));
        frame.routine.appendPrefix(present);
        return live;
    }
    if (frame.routine.blocks[empty].nodes.len() === 0 && frame.routine.blocks[present].nodes.len() === 0) {
        let choice = new NativeConditional(condition, right, live);
        choice.byRef =
            left.mode.read() &&
            addressable(source, left) &&
            addressable(source, fallback) &&
            !target.scalar &&
            !target.view &&
            !target.borrowed &&
            !descriptors;
        return frame.add(move(choice));
    }
    const output = chosen(frame, empty, right, present, live);
    frame.emit(new If(condition, empty, present));
    return output;
}

function coalescePlace(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    const left: borrow<Use> = node.left;
    const fallback: borrow<Use> = node.fallback;
    const acquire = node.acquire;
    const first = writeUse(frame, source, left);
    const original = source.body.expression(left.expression).type;
    if (absence(source.program, original)) {
        discard(frame, first);
        const right = writeUse(frame, source, fallback);
        return finishValue(frame, source, node.installs.no, right, "ref ");
    }
    if (!tagged(source.program, original)) {
        if (acquire !== null) {
            const resultPlace = left.save === null ? frame.hold(first, "ref ") : first;
            completeAt(frame, source, acquire);
            return finishValue(frame, source, node.installs.yes, resultPlace, "ref ");
        }
        return finishValue(frame, source, node.installs.yes, first, "ref ");
    }
    const row: borrow<Expression> = frame.routine.expressions[first];
    const held = is<Reference>(row) ? first : frame.hold(first, "ref ");
    const condition = frame.add(new Syntax(["", ".Tag == 0U"], [held]));
    const outer = frame.type;
    const extracted = sameStruct(source.program, original, result) ? held : armOf(frame, source, held, result);
    frame.type = outer;
    const block = frame.routine.child();
    frame.routine.enter(block);
    let right = writeUse(frame, source, fallback);
    const stopped = source.program.types.kind(source.body.expression(fallback.expression).type).same(kindNever);
    if (stopped) {
        finishNever(frame, right);
    } else {
        right = finishValue(frame, source, node.installs.no, right, "ref ");
    }
    frame.routine.leave();
    const present = frame.routine.child();
    frame.routine.enter(present);
    if (acquire !== null) {
        completeAt(frame, source, acquire);
    }
    const payload = finishValue(frame, source, node.installs.yes, extracted, "ref ");
    frame.routine.leave();
    if (stopped) {
        frame.emit(new If(condition, block, null));
        frame.routine.appendPrefix(present);
        return payload;
    }
    const hasWork = frame.routine.blocks[present].nodes.len() !== 0;
    if (frame.routine.blocks[block].nodes.len() !== 0 || hasWork) {
        frame.emit(new If(condition, block, hasWork ? present : null));
    }
    let choice = new NativeConditional(condition, right, payload);
    choice.byRef = true;
    return frame.add(move(choice));
}

export function writeUnionLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const operand = writeReceiver(frame, source, use, use.mode.mutable(), true);
    return unionRead(frame, source, use, operand);
}
