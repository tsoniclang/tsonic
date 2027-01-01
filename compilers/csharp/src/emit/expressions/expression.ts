import { comparedValue } from "../values/transfer.js";
import { formalSlot, formalType, operationSlot } from "../types/signature.js";
import { type Shapes } from "../../layout/size.js";
import { optionalForm, presentLoan } from "../values/optional.js";
import { branchRole, errorRole } from "@program/targets/selection/suggestions";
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
    Syntax,
    Binary,
    Child,
    Conditional as NativeConditional,
    Environment,
    TaskStart,
    Invoke,
    type Expression,
    FieldAccess,
} from "../../tree/expression.js";
import { kindNever } from "@types/domains/domains";
import { Type } from "../../tree/type.js";
import { armType } from "../../layout/typing.js";
import { expressionType, fieldSlot, writtenOf, itemSlot } from "../types/declared.js";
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
import { type Use, type Suspension, Lend, SelectOnly } from "@program/targets/control/events";
import {
    type Invocation,
    Forward,
    type Submissions,
    signalCompleted,
    type Target,
} from "@program/targets/control/bodies";
import { completeAt } from "../cleanup/entries.js";
import {
    finishValue,
    finishObservation,
    checkedElement,
    protectedValue,
    handoff,
    invoke,
    argumentBody,
    dispatchLocation,
} from "./calls.js";
import { retainedLoan, storedInput, unionInput, optionalLoan, lendsOptional } from "../../layout/loan.js";
import { constantOperand } from "../values/constant.js";
import { fieldAt } from "../../layout/class.js";
import { fieldOf, sharedField, armOf } from "../values/place.js";
import { tagged, absence, sameStruct, nullablePayload } from "../../layout/union.js";
import { deliverValue, presence, test, widenValue, unionRead } from "../values/union.js";
import { eventAt, nativeAt } from "../frame/events.js";
import { elementOf, beginAggregate, array, sliceOf } from "../values/array.js";
import { conversion, binaryNumber, unaryNumber, comparison } from "../values/number.js";
import { view } from "../values/view.js";
import { rowCount, rowAt } from "@platform/list";
import { If, Declare, Assign, Evaluate, Try, Return } from "../../tree/statement.js";
import { readPlace, addressable, sameLayout, requireLocation, storedLocation, inputPlace } from "./places.js";
import {
    writeFill,
    needsReceiver,
    jointLiteral,
    startLiteral,
    installField,
    appendRange,
    stageGroup,
    groupValue,
} from "./construction.js";
import { joinText } from "../values/text.js";
import { growsList } from "../values/growth.js";
import { suspend } from "../suspension/resume.js";
import type { TypeId } from "@types/rows/type-rows";
import { MachineTarget } from "@core/operations/machine";
import { CallSignature } from "@core/storage/signature";
import type { Representatives } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import { listHome, bindingSlot } from "../frame/bindings.js";
import { Id } from "@base/identity/id";
import { type InstanceKey, type ExternalKey } from "@core/storage/key";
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
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = entry.kind;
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
        if (
            writable &&
            is<CheckedElement>(frame.routine.expressions[value]) &&
            (acquire !== null || frame.returnPlace === null || frame.returnPlace !== id.position)
        ) {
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
    const saved = use.save;
    frame.storedResult = stored;
    const groups: borrow<Representatives> = source.layout.shapes.table.routines.groups;
    if (saved !== null && retainedLoan(groups, source.body.binding(saved).storage)) {
        const home = frame.routine.variables[frame.homes.local(saved)];
        frame.storedResult = new StoredResult(home.type.keyword === "global::Tsonic.Runtime.UnionLoan");
    }
    const earlier = frame.received;
    const initializing = frame.initializing;
    const initializes = initializing !== null && initializing.expression.position === use.expression.position;
    frame.received = null;
    frame.initializing = null;
    frame.resultHome = !use.mode.owned()
        ? null
        : saved !== null
          ? new ResultHome(frame.homes.local(saved), true)
          : initializes && initializing !== null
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

export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): uint32 {
    const value = constantOperand(source.layout.shapes, node.constant);
    if (value === null) {
        throw new Error("Unrepresentable selected literal");
    }
    const literal = frame.add(move(value));
    const install = node.install;
    if (install !== null && absence(source.program, source.body.expression(id).type)) {
        completeAt(frame, source, install);
        return literal;
    }
    return finishValue(frame, source, install, literal, "");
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
        const field = fieldAt(source.program, owner, part.position);
        const wanted = frame.type;
        const native = frame.routine.expressionTypes[receiver];
        frame.type = fieldSlot(source.layout.shapes, frame.scopes, writtenOf(native, owner), part.position);
        const value = fieldOf(frame, receiver, part.position);
        const result = source.body.expression(id).type;
        if (!writable && field.type.position !== result.position && tagged(source.program, result)) {
            return deliverValue(frame, source, field.type, result, value, wanted);
        }
        return value;
    }
    if (is<Element<Use>>(part)) {
        callOnly(frame, receiver);
        const index = writeUse(frame, source, part.selector);
        const event = eventAt(source.body, part.bounds);
        const checked = checkedElement(frame, source, event, receiver, index);
        return checked ?? elementOf(frame, receiver, index, false, writable);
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
        !expressionType(source.layout.shapes, frame.scopes, source.body, node.value.expression).view;
    const value = loan ? writeStoredLoan(frame, source, node.value) : writeUse(frame, source, node.value);
    // `T` as `T | null`: a value that is only read stays in its place.
    if (lendsOptional(frame.type) && node.value.mode.read() && source.body.place(node.value) !== null) {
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

export function writeNegate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Negate<Use>): uint32 {
    const value = writeUse(frame, source, node.value);
    return unaryNumber(frame, source, node, value);
}

export function writeCompare(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Compare<Use>): uint32 {
    const left = writeUse(frame, source, node.left);
    const right = writeUse(frame, source, node.right);
    return comparison(frame, source, node, comparedValue(frame, left), comparedValue(frame, right));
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
    const returning = frame.returnPlace !== null && frame.returnPlace === id.position;
    const places =
        !stored &&
        (writable ||
            frame.type.lentOptional ||
            (addressable(frame, source, node.yes, first) &&
                addressable(frame, source, node.no, second) &&
                (!frame.type.union || returning || sameLayout(frame, first, second)) &&
                !frame.type.view));
    if (frame.routine.blocks[yes].nodes.len() === 0 && frame.routine.blocks[no].nodes.len() === 0) {
        let choice = new NativeConditional(condition, first, second);
        choice.byRef = places;
        return frame.add(move(choice));
    }
    if (places && returning) {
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
    if (places && !writable && (frame.type.lentOptional || (node.yes.mode.read() && node.no.mode.read()))) {
        const type = frame.type;
        const element = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
        frame.type = new Type(`global::Tsonic.Runtime.Ref<${element}>`);
        frame.type.stackOnly = true;
        frame.requests.runtime.readJoin = true;
        const slot = frame.temporary(frame.type, frame.names ?? branchRole.names(null));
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
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part = rowAt(node.parts, i);
            if (is<Initializer<Use>>(part)) {
                nativeAt(frame, source, eventAt(source.body, part.install), signalCompleted);
            }
        }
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
    const value = environment(frame, source, node, forward);
    return finishValue(frame, source, node.complete, value, "");
}

// Whether the place comes from a property or a call that returns a reference.
function projected(frame: Frame, value: uint32): boolean {
    let at = value;
    while (true) {
        const row: borrow<Expression> = frame.routine.expressions[at];
        if (is<Reference>(row) && !row.constant) {
            const local = frame.routine.variables[row.slot];
            return !local.backing.isEmpty() || local.type.address;
        }
        if (!is<FieldAccess>(row)) {
            return is<Syntax>(row) && row.projection;
        }
        at = row.receiver;
    }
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
        const value = callReceiver(frame, source, node, receiver);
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
    const report = source.layout.shapes.selected.facts.driver.report;
    if (report === null) {
        throw new Error("Missing report for a background statement");
    }
    const held = frame.hold(task, "", source.body.expression(node.task.expression).names);
    const body = frame.routine.child();
    frame.routine.enter(body);
    const operation = frame.add(new TaskStart(held));
    frame.emit(new Evaluate(operation));
    frame.routine.leave();
    const handler = frame.routine.child();
    frame.routine.enter(handler);
    const fault = frame.temporary(new Type("global::Tsonic.Runtime.Fault"), errorRole.names(null));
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
    const condition = node.decisive ? frame.add(new Negated(new Child(result))) : result;
    if (!terminal) {
        frame.routine.enter(block);
        frame.emit(new Assign(result, value, "="));
        frame.routine.leave();
    }
    frame.emit(new If(condition, block, simple ? null : skip));
    return result;
}

// Each side lends its value or has none, and one of them lends.
function lentChoice(source: Source, yes: Use, no: Use): boolean {
    const first = absence(source.program, source.body.expression(yes.expression).type);
    const second = absence(source.program, source.body.expression(no.expression).type);
    return (yes.mode.read() || first) && (no.mode.read() || second) && !(first && second);
}

function armResult(frame: mut<Frame>, source: Source, use: Use, point: Point | null, target: TypeId | null): uint32 {
    const storage = frame.storedResult;
    const value =
        target !== null
            ? writeInto(frame, source, use, target, frame.type)
            : storage !== null && storage.payload && frame.type.union && use.mode.read()
              ? writeUnionLoan(frame, source, use)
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
    return deliverValue(frame, source, from, target, value, wanted);
}

// What an operation stores into a container has the form of its elements.
function storedSlot(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    use: Use,
    type: TypeId,
): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const receiver: borrow<Use | null> = node.receiver;
    if (receiver !== null) {
        const owner = expressionType(shapes, frame.scopes, source.body, receiver.expression);
        if (!owner.viewItem.isEmpty() && !owner.optional) {
            const item = itemSlot(shapes, frame.scopes, owner, type);
            if (item.keyword === owner.viewItem) {
                return item;
            }
        }
    }
    const own = expressionType(shapes, frame.scopes, source.body, use.expression);
    if (source.body.expression(use.expression).type.same(type)) {
        return own;
    }
    // An exchange hands out the value that was there, so its result has the type of the place.
    return source.body.expression(id).type.same(type)
        ? expressionType(shapes, frame.scopes, source.body, id)
        : armType(shapes, type);
}

export function writeArgument(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    index: uint32,
): uint32 {
    const use = rowAt(node.inputs, index);
    const signature = node.target.signature;
    const target: borrow<Target> = node.target.target;
    if (is<MachineTarget>(target)) {
        const destination = target.storedInput(source.program.types, index);
        if (destination === null) {
            return writeUse(frame, source, use);
        }
        const wanted = storedSlot(frame, source, id, node, use, destination);
        return writeInto(frame, source, use, destination, wanted);
    }
    // A function with a receiver can take it as its first ordinary input. The body names it apart from its parameters.
    const receives = is<CallSignature>(signature) && signature.receiver;
    const listed = receives && node.receiver === null;
    const type = is<CallSignature>(signature)
        ? source.program.input(source.program.at(signature.inputs, receives && !listed ? index + 1 : index)).type
        : source.program.types.parameterType(signature, index);
    const number = argumentBody(source, node);
    let interior = false;
    if (number !== null) {
        const body = source.layout.shapes.body(number);
        const receiver = body.signature.receiver;
        const formalInput =
            listed && index === 0 && receiver !== null
                ? receiver
                : rowAt(body.signature.parameters, listed ? index - 1 : index);
        const input = body.binding(formalInput);
        const slot = is<Id<InstanceKey>>(target)
            ? formalSlot(source.layout.shapes, frame.scopes, source.body, id, target, formalInput, type)
            : armType(source.layout.shapes, type);
        const formal = listHome(source.layout, input, slot);
        const to = is<Id<InstanceKey>>(target) ? formalType(source.layout.shapes, target, formalInput, type) : type;
        interior = formal.interior;
        if (storedInput(source.layout.shapes, body, formalInput, formal)) {
            return storedLoan(frame, source, use, formal.argument);
        }
        if (to.position !== type.position && input.mode.read()) {
            return writeInto(frame, source, use, to, formal);
        }
        if (formal.optional && input.mode.read()) {
            return writeInto(frame, source, use, to, lendsOptional(formal) ? optionalLoan(formal) : formal);
        }
        if (use.mode.owned()) {
            return writeInto(frame, source, use, to, formal);
        }
        if (formal.union && input.mode.read() && unionInput(source.layout.shapes, body, formalInput)) {
            return writeInto(frame, source, use, to, formal);
        }
        if (!use.mode.owned() && formal.view) {
            const original = writeUse(frame, source, use);
            if (formal.stackOnly) {
                callOnly(frame, original);
            }
            return frame.routine.expressionTypes[original].block ? sliceOf(frame, original) : original;
        }
    } else if (!use.mode.owned() && dispatchLocation(source, node, index)) {
        return writeStoredLoan(frame, source, use);
    }
    if (use.mode.owned() || (use.mode.read() && nullablePayload(source.program, type) !== null)) {
        const wanted = is<Id<ExternalKey>>(target)
            ? operationSlot(source.layout.shapes, frame.scopes, source.body, id, node, target, index, type)
            : armType(source.layout.shapes, type);
        return writeInto(frame, source, use, type, wanted);
    }
    const value = writeUse(frame, source, use);
    const placed = inputPlace(frame, source, use, type, value);
    if (interior) {
        frame.routine.expressionTypes[placed].interior = true;
    }
    return placed;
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

function callReceiver(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, use: Use): uint32 {
    const target: borrow<Target> = node.target.target;
    if (is<Id<InstanceKey>>(target)) {
        const selection: borrow<Selection> = source.layout.shapes.selected;
        const body = source.layout.shapes.body(selection.facts.bodies.instance(target));
        const receiver = body.signature.receiver;
        if (receiver !== null) {
            const input = body.binding(receiver);
            if (storedInput(source.layout.shapes, body, receiver, armType(source.layout.shapes, input.type))) {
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
    if (source.program.fieldsOf(owner) === null) {
        const container = frame.routine.variables[frame.homes.local(receiver)].type;
        const element = source.program.types.argument(owner, 0);
        const slot = itemSlot(source.layout.shapes, frame.scopes, container, element);
        return writeInto(frame, source, item.value, element, slot);
    }
    const field = fieldAt(source.program, owner, item.position);
    const home = frame.routine.variables[frame.homes.local(receiver)].type;
    const storage = fieldSlot(source.layout.shapes, frame.scopes, writtenOf(home, owner), item.position);
    if (field.content.owned()) {
        return writeInto(frame, source, item.value, field.type, storage);
    }
    if (storage.address) {
        return writeStoredLoan(frame, source, item.value);
    }
    if (storage.keyword === "global::Tsonic.Runtime.UnionLoan") {
        const value = writeUse(frame, source, item.value);
        return unionRead(frame, source, item.value, value);
    }
    return writeInto(frame, source, item.value, field.type, storage);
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
        const right = writeInto(frame, source, fallback, result, frame.type);
        return finishValue(frame, source, node.installs.no, right, "");
    }
    if (!tagged(source.program, original)) {
        if (acquire !== null) {
            const resultValue =
                left.save === null ? frame.hold(first, "", source.body.expression(left.expression).names) : first;
            completeAt(frame, source, acquire);
            return finishValue(frame, source, node.installs.yes, resultValue, "");
        }
        return finishValue(frame, source, node.installs.yes, first, "");
    }
    const outputType = frame.type;
    frame.type = frame.routine.expressionTypes[first];
    const held = left.save === null ? frame.hold(first, "", source.body.expression(left.expression).names) : first;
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
          ? writeUnionLoan(frame, source, fallback)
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
        ? unionRead(frame, source, left, held)
        : tagged(source.program, result)
          ? deliverValue(frame, source, original, result, held, outputType)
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
        if (acquire !== null) {
            const resultPlace =
                left.save === null ? frame.hold(first, "ref ", source.body.expression(left.expression).names) : first;
            completeAt(frame, source, acquire);
            return finishValue(frame, source, node.installs.yes, resultPlace, "ref ");
        }
        return finishValue(frame, source, node.installs.yes, first, "ref ");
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

export function writeUnionLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const operand = writeReceiver(frame, source, use, use.mode.mutable(), new StoredResult(true));
    return unionRead(frame, source, use, operand);
}

export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    const method = environmentMethod(source, node, forward);
    let result = new Environment(method);
    if (rowCount(node.captures) === 0) {
        return frame.add(move(result));
    }
    const nested = source.layout.shapes.body(method);
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const id = rowAt(nested.signature.captures, i);
        const binding = nested.binding(id);
        const formal = bindingSlot(source.layout, nested, id, armType(source.layout.shapes, binding.type));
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
        const home = captureHome(frame, value, source.body.expression(use.expression).names);
        result.captures.push(home);
    }
    return frame.add(move(result));
}
