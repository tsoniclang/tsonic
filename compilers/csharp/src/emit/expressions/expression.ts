import { functionKey } from "../../tree/callable.js";
import { calledForm } from "../types/callable.js";
import { writeLiteral } from "../values/literal.js";
import { comparedValue } from "../values/transfer.js";
import { formalType, operationSlot, storedSlot, Passed, calledOn, elementSlot } from "../types/signature.js";
import { argumentType, dispatchLocation, type Formal, formalOf, localCall, madeForPlace, targetOf } from "./targets.js";
import { adapt, lentChoice, optionalForm, presentLoan, Conversion } from "../values/optional.js";
import {
    type Frame,
    ResultHome,
    StoredResult,
    chosen,
    callOnly,
    discard,
    finishNever,
    loaded,
    mark,
} from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type ExpressionRef, BindingRef, type Point } from "@core/bodies/structure";
import {
    DefaultValue,
    CheckedElement,
    Reference,
    Negated,
    Binary,
    Child,
    Conditional as NativeConditional,
    Environment,
    type Expression,
} from "../../tree/expression.js";
import { kindNever } from "@types/domains/domains";
import { Type } from "../../tree/type.js";
import {
    declaredContent,
    expressionItem,
    expressionType,
    fieldSlot,
    fieldType,
    itemSlot,
    localType,
    writtenOf,
} from "../types/declared.js";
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
    Field,
    SharedField,
    ArmValue,
    Element,
    type ThroughLoan,
    FieldGroup,
    AppendRange,
    Initializer,
} from "@core/bodies/expressions";
import { type Use, type Suspension, Lend, SelectOnly } from "@program/targets/control/events";
import {
    type Invocation,
    Forward,
    type Submissions,
    type Target,
    Calculation,
    Callable,
    type PublishedExpression,
    DispatchSlot,
} from "@program/targets/control/bodies";
import { completeAt } from "../cleanup/entries.js";
import {
    finishValue,
    finishObservation,
    checkedElement,
    protectedValue,
    handoff,
    invoke,
    changingPlace,
    settleEarlier,
    presentLeft,
    startBackground,
} from "./calls.js";
import { retainedLoan, unionInput, unionLoan, optionalLoan, lendsOptional } from "../../layout/loan.js";
import { ownStruct } from "../../layout/class.js";
import { fieldOf, sharedField, armOf } from "../values/place.js";
import { tagged, absence, sameStruct, nullablePayload } from "../../layout/union.js";
import { deliverValue, presence, test, widenValue, unionRead } from "../values/union.js";
import { eventAt } from "../frame/events.js";
import { elementOf, ElementUse, beginAggregate, array, sliceOf } from "../values/array.js";
import { calculation, choice, conversion, binaryNumber, unaryNumber, comparison } from "../values/number.js";
import { view } from "../values/view.js";
import { rowCount, rowAt } from "@platform/list";
import { If, Declare, Assign } from "../../tree/statement.js";
import {
    droppedHome,
    readPlace,
    addressable,
    Arm,
    Arms,
    joinArms,
    requireLocation,
    storedLocation,
    inputPlace,
    lentPlace,
    projected,
} from "./places.js";
import {
    writeFill,
    needsReceiver,
    jointLiteral,
    startLiteral,
    installField,
    appendRange,
    stageGroup,
    groupValue,
    completeParts,
} from "./construction.js";
import { joinText } from "../values/text.js";
import { growsList } from "../values/growth.js";
import { suspend } from "../suspension/resume.js";
import type { TypeId } from "@types/rows/type-rows";
import { MachineTarget } from "@core/operations/machine";
import { bindingSlot } from "../frame/bindings.js";
import { Id } from "@base/identity/id";
import { type InstanceKey, type ExternalKey, type ClosureKey } from "@core/storage/key";
import { environmentMethod, captureHome } from "../types/environment.js";

export function writeExpression(frame: mut<Frame>, source: Source, id: ExpressionRef, writable: boolean): uint32 {
    const entry = source.body.expression(id);
    if (!entry.reachable) {
        return frame.add(new DefaultValue());
    }
    const priorNames = frame.names;
    frame.names = entry.names;
    const previous = frame.line;
    const site = frame.site;
    frame.site = entry.site;
    const outer = frame.type;
    frame.line = mark(source, entry.site);
    frame.type = source.program.types.kind(entry.type).same(kindNever)
        ? new Type("void")
        : expressionType(source.layout.shapes, frame.scopes, source.body, id);
    const node: borrow<PublishedExpression> = entry.kind;
    const kernel: borrow<Forward | Submissions | null> = entry.kernel;
    let value: uint32;
    if (is<Literal>(node)) {
        value = writeLiteral(frame, source, id, node);
    } else if (is<Read>(node)) {
        value = readPlace(frame, source, node);
    } else if (is<Projection<Use>>(node)) {
        value = writeProjection(frame, source, id, node, writable);
    } else if (is<TypeTest<Use>>(node)) {
        value = writeTypeTest(frame, source, id, node);
    } else if (is<Cast<Use>>(node)) {
        value = writeCast(frame, source, id, node);
    } else if (is<Calculation>(node)) {
        value = writeCalculation(frame, source, id, node);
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
        if (writable && acquire !== null && is<CheckedElement>(frame.routine.expressions[value])) {
            value = frame.hold(value, "ref ", frame.names);
        }
        if (acquire !== null) {
            completeAt(frame, source, acquire);
        }
    }
    if (is<Conditional<Use>>(node)) {
        value = finishValue(frame, source, node.test.decision, value, writable ? "ref " : "");
    } else if (is<ShortCircuit<Use> | Coalesce<Use>>(node)) {
        value = finishValue(frame, source, node.left.decision, value, writable ? "ref " : "");
    }
    frame.names = priorNames;
    frame.line = previous;
    frame.site = site;
    frame.type = outer;
    return value;
}

export function writeUse(frame: mut<Frame>, source: Source, use: Use): uint32 {
    return writeReceiver(frame, source, use, use.mode.mutable(), null);
}

function writeReceiver(
    frame: mut<Frame>,
    source: Source,
    use: Use,
    writable: boolean,
    stored: StoredResult | null,
): uint32 {
    const value = writeTarget(frame, source, use, writable, stored);
    if (is<Lend | SelectOnly>(use.access) && (writable || !frame.routine.expressionTypes[value].scalar)) {
        requireLocation(frame, source, use);
    }
    return value;
}

// The place of a store is only assigned, so a CLR property serves it as well as a field.
export function writeTarget(
    frame: mut<Frame>,
    source: Source,
    use: Use,
    writable: boolean,
    stored: StoredResult | null,
): uint32 {
    if (!source.body.expression(use.expression).reachable) {
        return frame.add(new DefaultValue());
    }
    const prior = frame.storedResult;
    const previous = frame.resultHome;
    const saved = use.save ?? droppedHome(frame, use);
    frame.storedResult = stored;
    const definition = source.layout.shapes.table.routines.definition(source.body.number);
    if (saved !== null && retainedLoan(definition, source.body.binding(saved).storage)) {
        const home = frame.routine.variables[frame.homes.local(saved)];
        frame.storedResult = new StoredResult(home.type.unionLoan);
    }
    const earlier = frame.received;
    const initializing = frame.initializing;
    const initializes = initializing !== null && initializing.expression.position === use.expression.position;
    frame.received = null;
    frame.initializing = null;
    frame.resultHome =
        saved !== null
            ? new ResultHome(frame.homes.local(saved), use.mode.owned())
            : use.mode.owned() && initializes && initializing !== null
              ? new ResultHome(initializing.local, false)
              : null;
    const value = writeExpression(frame, source, use.expression, writable);
    frame.storedResult = prior;
    const result = finishObservation(frame, source, use, value, stored !== null);
    frame.resultHome = previous;
    if (saved !== null || !initializes) {
        frame.received = earlier;
    }
    return result;
}

export function writeProjection(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Projection<Use>,
    writable: boolean,
): uint32 {
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    const base = writeReceiver(
        frame,
        source,
        node.base,
        writable || node.base.mode.mutable(),
        is<ThroughLoan>(part) ? new StoredResult(false) : null,
    );
    const receiver = is<Field | SharedField | ArmValue | Element<Use>>(part) ? loaded(frame, base) : base;
    if (is<Field>(part)) {
        const owner = source.body.expression(node.base.expression).type;
        const wanted = frame.type;
        const native = frame.routine.expressionTypes[receiver];
        frame.type = fieldSlot(source.layout.shapes, frame.scopes, writtenOf(native, owner), part.position);
        const value = fieldOf(frame, receiver, part.position);
        const result = source.body.expression(id).type;
        const declared = fieldType(source.layout.shapes, owner, part.position, result);
        if (!writable && !declared.same(result) && tagged(source.program, result)) {
            return deliverValue(frame, source, new Conversion(declared, result), value, wanted);
        }
        return value;
    }
    if (is<Element<Use>>(part)) {
        callOnly(frame, receiver);
        const index = writeUse(frame, source, part.selector);
        const event = eventAt(source.body, part.bounds);
        const element = source.program.types.argument(source.body.expression(node.base.expression).type, 0);
        const read = new ElementUse(index, element, false, writable);
        return checkedElement(frame, source, event, receiver, read) ?? elementOf(frame, source, receiver, read);
    }
    if (is<SharedField>(part)) {
        return sharedField(frame, source, receiver, part, source.body.expression(node.base.expression).type);
    }
    if (is<ArmValue>(part)) {
        return armOf(frame, source, receiver, part.type);
    }
    return receiver;
}

export function writeTypeTest(frame: mut<Frame>, source: Source, id: ExpressionRef, node: TypeTest<Use>): uint32 {
    const value = writeUse(frame, source, node.value);
    const ready = finishValue(frame, source, node.value.handoff, value, "");
    return choice(frame, source, id, ready) ?? test(frame, source, node, ready);
}

export function writeCast(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Cast<Use>): uint32 {
    const loan =
        node.delivery !== null &&
        !node.value.mode.owned() &&
        !expressionType(source.layout.shapes, frame.scopes, source.body, node.value.expression).view;
    const value = loan ? writeStoredLoan(frame, source, node.value) : writeUse(frame, source, node.value);
    // `T` as `T | null`: a value that is only read stays in its place.
    if (lendsOptional(frame.type) && node.value.mode.read() && lentPlace(source, node.value)) {
        frame.type = optionalLoan(frame.type);
    }
    let result: uint32;
    if (node.numeric !== null) {
        const converted = conversion(frame, source, node, value);
        result = protectedValue(frame, source, eventAt(source.body, node.value.handoff), converted, "");
    } else if (node.delivery !== null) {
        result = view(frame, source, node, value);
    } else {
        result = widenValue(frame, source, node, value, source.body.expression(id).type);
    }
    return finishValue(frame, source, node.value.handoff, result, "");
}

export function writeScalar(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Scalar<Use>): uint32 {
    const left = writeUse(frame, source, node.left);
    const right: borrow<Use | null> = node.right;
    const value = right === null ? null : writeUse(frame, source, right);
    const computed = binaryNumber(frame, source, node, left, value);
    const checked = protectedValue(frame, source, eventAt(source.body, node.compute), computed, "");
    return finishValue(frame, source, node.compute, checked, "");
}

// An operation on a type parameter.
function writeCalculation(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Calculation): uint32 {
    const left = writeUse(frame, source, node.left);
    const right: borrow<Use | null> = node.right;
    const value = right === null ? null : writeUse(frame, source, right);
    const computed = calculation(frame, source, node, left, value);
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
    return comparison(frame, source, id, comparedValue(frame, left), comparedValue(frame, right));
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
    const stored = frame.storedResult !== null && !node.yes.mode.owned() && !node.no.mode.owned();
    const target = stored ? null : source.body.expression(id).type;
    if (!stored && !writable && lendsOptional(frame.type) && lentChoice(source, node.yes, node.no)) {
        frame.type = optionalLoan(frame.type);
    }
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
        const test = yesNever ? condition : frame.add(new Negated(new Child(condition)));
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
    const around = frame.lead;
    const lead = frame.routine.child();
    frame.lead = !stored && (writable || (node.yes.mode.read() && node.no.mode.read())) ? lead : null;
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
    frame.joined(around, lead);
    if (statement) {
        frame.emit(new If(condition, yes, no));
        const done = frame.add(new DefaultValue());
        frame.performed = done;
        return done;
    }
    const arms = new Arms(condition, new Arm(yes, first), new Arm(no, second), writable, stored);
    return joinArms(frame, source, id, node, arms);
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
    const condition = node.decisive ? frame.add(new Negated(new Child(result))) : result;
    if (!terminal) {
        frame.routine.enter(block);
        frame.emit(new Assign(result, value, "="));
        frame.routine.leave();
    }
    frame.emit(new If(condition, block, simple ? null : skip));
    return result;
}

export function writeConstruct(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    const slot = frame.homes.local(node.receiver);
    frame.type = frame.routine.variables[slot].type;
    let values: uint32[] = [];
    const joint = jointLiteral(frame, source, node);
    let incremental = !joint && needsReceiver(frame, source, node);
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
            const prefix = joint && !incremental && i !== 0 ? frame.routine.child() : null;
            if (prefix !== null) {
                frame.routine.enter(prefix);
            }
            const value = initialValue(frame, source, part, node.receiver);
            if (prefix !== null) {
                frame.routine.leave();
                if (frame.routine.blocks[prefix].nodes.len() !== 0) {
                    startLiteral(frame, source, node, values);
                    frame.routine.appendPrefix(prefix);
                    incremental = true;
                }
            }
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
    if (joint && !incremental) {
        completeParts(frame, source, node);
    }
    const result = incremental ? receiver : array(frame, source, node, values);
    completeAt(frame, source, node.complete);
    frame.grown = grows;
    return result;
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
                values[held] = frame.hold(
                    values[held],
                    "",
                    source.body.expression(rowAt(node.parts, held).expression).names,
                );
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
    const method = environmentMethod(source, node, forward);
    const target = node.functionId;
    const native = forward === null && !is<Id<ClosureKey> | Id<InstanceKey>>(target);
    const named = native || (forward === null && is<Id<InstanceKey>>(target));
    // An arrow is a class itself. A function with a name has one class for each type that it is a value of.
    let result = new Environment(method, named ? functionKey(method, native, frame.type.keyword) : "");
    if (rowCount(node.captures) === 0) {
        const bare = frame.add(move(result));
        return finishValue(frame, source, node.complete, bare, "");
    }
    const nested = source.layout.shapes.body(method);
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const id = rowAt(nested.signature.captures, i);
        const binding = nested.binding(id);
        // An arrow stands in the function around it, so its captures have the types of this body.
        const slot = localType(source.layout.shapes, frame.scopes, binding.type);
        const formal = bindingSlot(source.layout, nested, id, slot);
        const use = rowAt(node.captures, i);
        let value: uint32;
        if (!formal.mode.isEmpty()) {
            value = writeStoredLoan(frame, source, use);
        } else {
            const observed = writeUse(frame, source, use);
            value = formal.type.unionLoan ? unionRead(frame, source, use, observed, formal.type) : observed;
        }
        const home = captureHome(frame, value, source.body.expression(use.expression).names);
        result.captures.push(home);
    }
    const value = frame.add(move(result));
    return finishValue(frame, source, node.complete, value, "");
}

export function writeCall(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Call<Use, Invocation>): uint32 {
    let values: uint32[] = [];
    const pending = frame.places;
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
        const target = targetOf(source, frame.scopes, id, node);
        const value = target.kept(source, frame.scopes)
            ? writeStoredLoan(frame, source, receiver)
            : writeUse(frame, source, receiver);
        if (!eventAt(source.body, receiver.observe).reachable) {
            return value;
        }
        if (interrupted) {
            discard(frame, value);
        } else {
            values.push(value);
            frame.places += projected(frame, value) ? 1 : 0;
        }
    }
    for (let i: uint32 = 0; i < rowCount(node.inputs); i += 1) {
        if (madeForPlace(frame, source, id, node, i)) {
            settleEarlier(frame, values);
        }
        const value = writeArgument(frame, source, id, node, i);
        if (!eventAt(source.body, rowAt(node.inputs, i).observe).reachable) {
            frame.places = pending;
            return value;
        }
        if (interrupted) {
            discard(frame, value);
        } else {
            values.push(value);
            frame.places += projected(frame, value) ? 1 : 0;
        }
    }
    frame.places = pending;
    handoff(frame, source, node, values);
    return invoke(frame, source, node, values, id);
}

export function writeStart(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Start<Use>): uint32 {
    const task = writeUse(frame, source, node.task);
    if (!node.background) {
        return task;
    }
    return startBackground(frame, source, node, task);
}

export function writeWait(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Wait<Use, Suspension>): uint32 {
    const value = writeUse(frame, source, node.task);
    const task = finishValue(frame, source, node.task.handoff, value, "");
    const wanted = frame.type;
    if (!wanted.nullable()) {
        return suspend(frame, source, node.waiting, task, true);
    }
    frame.type = expressionItem(source.layout.shapes, frame.scopes, source.body, id);
    const result = suspend(frame, source, node.waiting, task, true);
    frame.type = wanted;
    return adapt(frame, result, wanted);
}

function armResult(frame: mut<Frame>, source: Source, use: Use, point: Point | null, target: TypeId | null): uint32 {
    const storage = frame.storedResult;
    const value =
        target !== null
            ? writeInto(frame, source, use, target, frame.type)
            : storage !== null && storage.payload && frame.type.union && use.mode.read()
              ? writeUnionLoan(frame, source, use, unionLoan(frame.type))
              : writeStoredLoan(frame, source, use);
    const reference = target !== null && use.mode.mutable() && !frame.type.view ? "ref " : "";
    return finishValue(frame, source, point, value, reference);
}

export function writeInto(frame: mut<Frame>, source: Source, use: Use, target: TypeId, wanted: Type): uint32 {
    const value = writeUse(frame, source, use);
    if (!eventAt(source.body, use.observe).reachable) {
        return value;
    }
    const saved = use.save;
    const slot = frame.routine.expressionTypes[value];
    const from =
        saved !== null && (slot.union || optionalForm(slot))
            ? source.body.binding(saved).type
            : source.body.expression(use.expression).type;
    return deliverValue(frame, source, new Conversion(from, target), value, wanted);
}

export function writeArgument(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    index: uint32,
): uint32 {
    const use = rowAt(node.inputs, index);
    const target: borrow<Target> = node.target.target;
    if (is<MachineTarget>(target)) {
        const destination = target.storedInput(source.program.types, index);
        if (destination === null) {
            return writeUse(frame, source, use);
        }
        const element = index === 0 ? null : elementSlot(source, frame.scopes, rowAt(node.inputs, 0), destination);
        const wanted = element ?? storedSlot(source, frame.scopes, id, use, destination);
        return writeInto(frame, source, use, destination, wanted);
    }
    const type = argumentType(source, node, targetOf(source, frame.scopes, id, node), index);
    const callee: borrow<Use | null> = node.callee;
    if (is<Callable>(target) && callee !== null && localCall(frame, source, callee) === null) {
        return writeInput(frame, source, callee, use, new Passed(type, index));
    }
    const formal = formalOf(source, frame.scopes, id, node, index);
    if (formal !== null) {
        const ready = writeFormal(frame, source, use, type, formal);
        if (ready !== null) {
            return ready;
        }
    } else if (!use.mode.owned() && dispatchLocation(source, node, index)) {
        return writeStoredLoan(frame, source, use);
    } else if (use.mode.read() && is<DispatchSlot>(target)) {
        const slot = localType(source.layout.shapes, frame.scopes, type);
        if (lendsOptional(slot)) {
            return writeInto(frame, source, use, type, optionalLoan(slot));
        }
    }
    if (use.mode.owned() || (use.mode.read() && nullablePayload(source.program, type) !== null)) {
        const wanted = is<Id<ExternalKey>>(target)
            ? operationSlot(source, frame.scopes, calledOn(node, id), target, new Passed(type, index))
            : localType(source.layout.shapes, frame.scopes, type);
        return writeInto(frame, source, use, type, wanted);
    }
    const value = writeUse(frame, source, use);
    const placed = inputPlace(frame, source, use, type, value);
    return formal !== null && formal.slot.interior ? changingPlace(frame, source, use, placed) : placed;
}

// An argument in a form that the written function declares for it. Null for a plain loan of the value.
function writeFormal(frame: mut<Frame>, source: Source, use: Use, type: TypeId, formal: Formal): uint32 | null {
    const slot = formal.slot;
    const read = formal.mode.read();
    const to = formalType(source.layout.shapes, formal.body, formal.input, type);
    if (formal.kept) {
        return storedLoan(frame, source, use, slot.argument);
    }
    if (to.position !== type.position && read) {
        return writeInto(frame, source, use, to, slot);
    }
    if (slot.optional && read) {
        return writeInto(frame, source, use, to, lendsOptional(slot) ? optionalLoan(slot) : slot);
    }
    if (use.mode.owned()) {
        return writeInto(frame, source, use, to, slot);
    }
    const body = source.layout.shapes.body(formal.body);
    if (slot.union && read && unionInput(source.layout.shapes, body, formal.input)) {
        return writeInto(frame, source, use, to, slot);
    }
    if (!slot.view) {
        return null;
    }
    const original = writeUse(frame, source, use);
    if (slot.stackOnly) {
        callOnly(frame, original);
    }
    return frame.routine.expressionTypes[original].block ? sliceOf(frame, original) : original;
}

// The argument in the form that the class of the function type declares for this input.
function writeInput(frame: mut<Frame>, source: Source, callee: Use, use: Use, passed: Passed): uint32 {
    const form = calledForm(source.layout.shapes, frame.scopes, source.body, callee.expression);
    const family = source.layout.callables.families[form.family];
    const index = passed.index ?? 0;
    const input = form.inputs[index];
    if (family.loan(index)) {
        return storedLoan(frame, source, use, true);
    }
    if (input.form === "ref") {
        return writeUse(frame, source, use);
    }
    const value = writeInto(frame, source, use, passed.type, input.type);
    return family.interior.contains(index) ? changingPlace(frame, source, use, value) : value;
}

export function writeStoredLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    return storedLoan(frame, source, use, false);
}

// `whole` is for an input whose declared type is a parameter.
function storedLoan(frame: mut<Frame>, source: Source, use: Use, whole: boolean): uint32 {
    const value = writeReceiver(frame, source, use, use.mode.mutable(), new StoredResult(false));
    const loan = storedLocation(frame, source, use, value);
    return whole || !use.mode.read() ? loan : presentLoan(frame, loan);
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
    const own = source.body.expression(item.value.expression).type;
    if (!ownStruct(source.program, owner)) {
        const container = frame.routine.variables[frame.homes.local(receiver)].type;
        const element = source.program.types.argument(owner, 0);
        const slot = itemSlot(source.layout.shapes, frame.scopes, container, element);
        return writeInto(frame, source, item.value, element, slot);
    }
    const type = fieldType(source.layout.shapes, owner, item.position, own);
    const home = frame.routine.variables[frame.homes.local(receiver)].type;
    const storage = fieldSlot(source.layout.shapes, frame.scopes, writtenOf(home, owner), item.position);
    if (declaredContent(source.layout.shapes, owner, item.position).owned()) {
        return writeInto(frame, source, item.value, type, storage);
    }
    if (storage.address) {
        return writeStoredLoan(frame, source, item.value);
    }
    if (storage.unionLoan) {
        const value = writeUse(frame, source, item.value);
        return unionRead(frame, source, item.value, value, storage);
    }
    return writeInto(frame, source, item.value, type, storage);
}

export function writeCoalesce(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Coalesce<Use>): uint32 {
    const result = source.body.expression(id).type;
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
        const right = writeInto(frame, source, fallback, result, frame.type);
        return finishValue(frame, source, node.installs.no, right, "");
    }
    if (!tagged(source.program, original)) {
        return presentLeft(frame, source, node, first, "");
    }
    const outputType = frame.type;
    frame.type = frame.routine.expressionTypes[first];
    const held = left.save === null ? frame.once(first, "", source.body.expression(left.expression).names) : first;
    frame.type = outputType;
    const condition = presence(frame, held, false);
    const empty = frame.routine.child();
    const present = frame.routine.child();
    frame.routine.enter(empty);
    const stopped = source.program.types.kind(source.body.expression(fallback.expression).type).same(kindNever);
    const borrowed = left.mode.read() && fallback.mode.read() && outputType.union;
    let right = stopped
        ? writeUse(frame, source, fallback)
        : borrowed
          ? writeUnionLoan(frame, source, fallback, outputType)
          : writeInto(frame, source, fallback, result, outputType);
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
        ? unionRead(frame, source, left, held, outputType)
        : tagged(source.program, result)
          ? deliverValue(frame, source, new Conversion(original, result), held, outputType)
          : armOf(frame, source, held, result);
    const live = finishValue(frame, source, node.installs.yes, extracted, "");
    frame.routine.leave();
    const liveType = frame.routine.expressionTypes[live];
    const descriptors =
        liveType.unionLoan && (stopped || frame.routine.expressionTypes[right].keyword === liveType.keyword);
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
            addressable(frame, source, left, held) &&
            addressable(frame, source, fallback, right) &&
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
        return presentLeft(frame, source, node, first, "ref ");
    }
    const row: borrow<Expression> = frame.routine.expressions[first];
    const held = is<Reference>(row) ? first : frame.hold(first, "ref ", source.body.expression(left.expression).names);
    const condition = presence(frame, held, false);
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

export function writeUnionLoan(frame: mut<Frame>, source: Source, use: Use, wanted: Type): uint32 {
    const operand = writeReceiver(frame, source, use, use.mode.mutable(), new StoredResult(true));
    return unionRead(frame, source, use, operand, wanted);
}
