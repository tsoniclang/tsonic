import { DetachTask, RetainTask, StartTask } from "../../tree/choices.js";
import { enterDecision, projectedArm } from "../statements/patterns.js";
import { inputHome } from "../frame/bindings.js";
import { bound } from "../values/text.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    AppendRange,
    ArmValue,
    Call,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    Initializer as FieldInput,
    Fill,
    FunctionValue,
    Interpolate,
    Literal,
    Field as Member,
    Negate,
    Prefix,
    Projection,
    Read,
    Scalar,
    SharedField,
    ShortCircuit,
    Start,
    ThroughLoan,
    TypeTest,
    Wait,
    type Element as SharedElement,
} from "@core/bodies/expressions";
import type { Arm } from "@core/bodies/statements";
import { BindingRef, type ExpressionRef, Point, sameNode, samePoint } from "@core/bodies/structure";
import type { ClosureKey } from "@core/storage/key";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    Calculation,
    type PublishedExpression,
    ConstructorBody,
    Host,
    Task,
    nativeSignal,
    signalCompleted,
} from "@program/targets/control/bodies";
import type { Invocation } from "@program/targets/control/bodies";
import { type OpenNumber } from "@types/builtins/open-numbers";
import type { TypeRow } from "@types/rows/type-rows";
import {
    SymbolicLiteral,
    CopyValue,
    Immediate,
    Impossible,
    Lend,
    Path,
    Deferred,
    MoveValue,
} from "@program/targets/control/events";
import type { Outcome, Suspension, Use } from "@program/targets/control/events";
import type { Facts } from "@program/targets/selection/facts";
import { optionalPayload } from "@program/types/type-contents";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { kindArray, kindList, kindNever, kindVoid, kindString } from "@types/domains/domains";
import { relationEqual } from "@types/domains/operators";
import { readPassing } from "@types/rows/type-rows";
import { invocationEffect, plain } from "../adapters/plain.js";
import { proceed } from "../cleanup/entries.js";
import { continues } from "../cleanup/route.js";
import { apart, constantElement, directBase } from "./adjacent.js";
import { prepareInput, taskBody, directInput, heldInput, handoff, invoke, ownCircle, pinned } from "./calls.js";
import {
    appendRange,
    installField,
    heldItem,
    savedOwner,
    installGroup,
    arrives,
    openList,
    rangeSource,
    buildsAll,
    directSequence,
    sequenceItem,
} from "./construction.js";
import {
    growsAt,
    growsNot,
    rangeCall,
    spreadList,
    growFrom,
    growList,
    growText,
    growsText,
    textPart,
    shownPart,
} from "./growth.js";
import {
    discard,
    compared,
    bindValue,
    ownerValue,
    projectionPlace,
    readAddress,
    receiverField,
    save,
    moduleConstant,
} from "./places.js";
import { completeReceiver } from "./receiver.js";
import { afterValue, checkedValue, decisiveArm, neverBuilt, sameObject, shortCircuit } from "./results.js";
import { tested } from "./separate.js";
import { finishUse } from "./use.js";
import { eventAt, handled, outcomesAt, written } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { callerLoan, type Source } from "../frame/source.js";
import { bound as checkBound, element, ElementOperands, readBase } from "../operations/list.js";
import { awaitValue } from "../suspension/resume.js";
import { captureName, captureSlot } from "../types/environment.js";
import { Forms } from "../types/typing.js";
import { ArmSource, common } from "../values/arm.js";
import { zeroArray } from "../values/array.js";
import { constant } from "../values/constant.js";
import { scalarName } from "../types/generic.js";
import {
    numericRule,
    writtenNumber,
    arithmetic,
    checked,
    convert,
    logicalRight,
    relation,
    single,
} from "../values/number.js";
import { converts, fieldPlace } from "../values/storage.js";
import { convertUnion, deliverUnion, readMember, storedView, test, widen, resultUnion } from "../values/union.js";
import { wholeArm, coalesceTest, lendArms, lentFallback, sameForm, view } from "../values/view.js";
import { identity } from "../../layout/class.js";
import { environmentName } from "../../layout/environment.js";
import { absence, nullable } from "../../layout/union.js";
import { concat } from "../../platform/format.js";
import { arrowPath, closureName } from "../../selection/names.js";
import {
    Field,
    Absurd,
    Address,
    FunctionValue as Arrow,
    Binary,
    Builtin,
    Method,
    Captured,
    Cloned,
    Excluded,
    type Expression,
    IfValue,
    Initializer,
    Launch,
    Load,
    Matches,
    Negated,
    ObjectValue,
    Optional,
    TailValue,
    Template,
    TemplatePart,
    Truth,
    Tuple,
    Variable,
    VariantPath,
    Vector,
} from "../../tree/expression.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { Arity, ArrowForm } from "../../tree/type.js";

export function operand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    const value = writeUse(frame, page, use, null);
    if (value === null) {
        throw new Error("Selected operand has no Rust value");
    }
    return value;
}

export function writeUse(frame: mut<Frame>, page: Source, use: Use, owner: Point | null): ExpressionId | null {
    const child = writeExpression(frame, page, use);
    return finishUse(frame, page, use, child, owner);
}

export function writeExpression(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const id = use.expression;
    if (!page.body.expression(id).reachable) {
        return frame.expression(new Excluded());
    }
    const outer = frame.suggestion;
    frame.suggestion = id;
    const value = dispatch(frame, page, use);
    frame.suggestion = outer;
    if (value === null || !page.program.types.kind(page.body.expression(id).type).same(kindNever)) {
        return value;
    }
    // A place of a type without values cannot be read. Rust sees that nothing follows a match on it.
    const row = frame.tree.expressionAt(value);
    return is<Absurd | Excluded>(row) ? value : frame.expression(new Absurd(value));
}

function dispatch(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const id = use.expression;
    const node: borrow<PublishedExpression> = page.body.expression(id).kind;
    if (is<SymbolicLiteral>(node) && is<OpenNumber>(node.value)) {
        const type = scalarName(page, node.value.type);
        const literal = writtenNumber(frame.tree, node.value, type);
        return afterValue(frame, page, literal, node.install);
    }
    if (is<Calculation>(node)) {
        return calculation(frame, page, node);
    }
    if (is<Literal>(node)) {
        const literal = constant(frame.tree, new Forms(page.program, page.layout), node.constant);
        return literal === null ? null : afterValue(frame, page, literal, node.install);
    }
    if (is<Read>(node)) {
        const result = writeRead(frame, page, id, node);
        const at = node.acquire;
        if (at !== null) {
            proceed(frame, page, at);
        }
        return result;
    }
    if (is<Projection<Use>>(node)) {
        const result = writeProjection(frame, page, use, node);
        if (result !== null && readAddress(frame, page, use, result)) {
            frame.tree.referenceResult(result);
        }
        const at = node.acquire;
        if (at !== null) {
            proceed(frame, page, at);
        }
        return result;
    }
    if (is<TypeTest<Use>>(node)) {
        const input = operand(frame, page, node.value);
        return test(frame, page, node, input);
    }
    if (is<Cast<Use>>(node)) {
        return writeCast(frame, page, use, node);
    }
    if (is<Scalar<Use>>(node)) {
        return writeScalar(frame, page, node);
    }
    if (is<Negate<Use>>(node)) {
        return writeNegate(frame, page, id, node);
    }
    if (is<Compare<Use>>(node)) {
        return writeCompare(frame, page, id, node);
    }
    if (is<Prefix<Use>>(node)) {
        return writePrefix(frame, page, id, node);
    }
    if (is<Conditional<Use>>(node)) {
        return writeConditional(frame, page, id, node);
    }
    if (is<ShortCircuit<Use>>(node)) {
        return writeShortCircuit(frame, page, id, node);
    }
    if (is<Coalesce<Use>>(node)) {
        return writeCoalesce(frame, page, use, node);
    }
    if (is<Construct<Use>>(node)) {
        return writeConstruct(frame, page, id, node);
    }
    if (is<Fill>(node)) {
        return zeroArray(frame, page, node, page.body.expression(id).type);
    }
    if (is<Interpolate<Use>>(node)) {
        return writeInterpolate(frame, page, id, node);
    }
    if (is<FunctionValue<Use>>(node)) {
        const callable = writeFunctionValue(frame, page, id, node);
        return callable === null ? null : afterValue(frame, page, callable, node.complete);
    }
    if (is<Call<Use, Invocation>>(node)) {
        const result = writeCall(frame, page, use, node, false);
        if (result !== null && readAddress(frame, page, use, result)) {
            frame.tree.referenceResult(result);
        }
        return result;
    }
    if (is<Start<Use>>(node)) {
        return writeStart(frame, page, id, node);
    }
    return writeWait(frame, page, id, node);
}

function writeRead(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Read): ExpressionId | null {
    const root = node.root;
    if (is<BindingRef>(root)) {
        const home = ownerValue(frame, root, false, false);
        return readMember(frame, page, page.body.expression(id).type, root, home);
    }
    return moduleConstant(frame, page, root);
}

function writeProjection(frame: mut<Frame>, page: Source, use: Use, node: Projection<Use>): ExpressionId | null {
    const outer = frame.readBase;
    frame.readBase = readBase(frame, node, use);
    const value = operand(frame, page, node.base);
    frame.readBase = outer;
    const type = page.body.expression(node.base.expression).type;
    const part: borrow<Member | SharedField | ArmValue | SharedElement<Use> | ThroughLoan> = node.part;
    const forms = new Forms(page.program, page.layout);
    if (is<Member>(part)) {
        const form = page.body.form;
        const base: borrow<PublishedExpression> = page.body.expression(node.base.expression).kind;
        if (is<ConstructorBody>(form) && is<Read>(base)) {
            const root = base.root;
            if (is<BindingRef>(root) && root.position === form.receiver.position) {
                return receiverField(frame, page, root, part.position, false);
            }
        }
        if (is<Read>(base) && is<BindingRef>(base.root)) {
            const home = frame.separated.find(base.root.position, part.position);
            if (home !== null) {
                return ownerValue(frame, home, is<MoveValue>(use.access), use.mode.mutable());
            }
        }
        return fieldPlace(frame.tree, forms, value, type, part.position);
    }
    if (is<ThroughLoan>(part)) {
        const base: borrow<PublishedExpression> = page.body.expression(node.base.expression).kind;
        if (
            is<Read>(base) &&
            is<BindingRef>(base.root) &&
            page.layout.valueBinding(page.body.number, base.root.position) &&
            !frame.tree.isReference(value)
        ) {
            return value;
        }
        if (!page.layout.pointer(type, node.base.mode) && !frame.tree.isReference(value)) {
            return value;
        }
        if (is<Field>(frame.tree.expressionAt(value)) && !converts(frame.tree, value)) {
            // The field holds the loan itself, so a call can lend it again without an address of its referent.
            frame.tree.referenceResult(value);
        }
        return frame.expression(new Load(value, true));
    }
    const loan = storedView(frame, page, node.base);
    const owner = new ArmSource(type, value, loan, node.base.mode.mutable());
    if (is<ArmValue>(part)) {
        return projectedArm(frame, page, use, owner, part.type);
    }
    if (is<SharedField>(part)) {
        return common(frame.tree, forms, owner, part);
    }
    const index = operand(frame, page, part.selector);
    return element(frame, page, node, use, new ElementOperands(value, index));
}

function writeCast(frame: mut<Frame>, page: Source, use: Use, node: Cast<Use>): ExpressionId | null {
    const value = operand(frame, page, node.value);
    const numeric = node.numeric;
    if (numeric !== null) {
        const at = node.value.handoff;
        const event = eventAt(page.body, at);
        const checked = event.reachable && event.check !== null;
        const result = convert(frame.tree, numeric, value, checked);
        return result === null ? null : checkedValue(frame, page, at, result, false);
    }
    if (node.delivery !== null) {
        return view(frame, page, node, value);
    }
    return widen(frame, page, node, value, use);
}

function calculation(frame: mut<Frame>, page: Source, node: Calculation): ExpressionId | null {
    const left = operand(frame, page, node.left);
    const input: borrow<Use | null> = node.right;
    const right = input === null ? null : operand(frame, page, input);
    const form = node.operation.form;
    const other = is<Id<TypeRow>>(form) ? form : input === null ? null : page.body.expression(input.expression).type;
    const name = other === null ? null : scalarName(page, other);
    const rule = numericRule(form, scalarName(page, node.operation.type), name);
    const binary = rule.binary;
    if (binary !== null) {
        if (right === null) {
            throw new Error("Binary calculation lost its right operand");
        }
        return frame.expression(new Binary(left, binary, right));
    }
    const method = rule.method;
    if (method === null) {
        return rule.bound === null ? left : frame.expression(new Negated(left));
    }
    let inputs = new IdList<Expression>();
    inputs.append(left);
    if (right !== null) {
        inputs.append(right);
    }
    const run = frame.tree.expressions.run(inputs);
    const event = eventAt(page.body, node.compute);
    const fails = event.reachable && event.check !== null;
    if (fails && !rule.checked) {
        throw new Error("A fallible calculation selected a total operation");
    }
    const value = frame.expression(new Builtin(method, run, fails));
    if (fails) {
        return checkedValue(frame, page, node.compute, value, false);
    }
    return rule.checked ? frame.expression(new Method(value, "unwrap")) : value;
}

function writeScalar(frame: mut<Frame>, page: Source, node: Scalar<Use>): ExpressionId | null {
    const left = operand(frame, page, node.left);
    const input: borrow<Use | null> = node.right;
    if (input === null) {
        return single(frame.tree, node.operation, left);
    }
    const right = operand(frame, page, input);
    const computation = eventAt(page.body, node.compute);
    if (computation.reachable && computation.check !== null) {
        const result = checked(frame.tree, node.operation, left, right);
        if (result !== null) {
            return checkedValue(frame, page, node.compute, result, false);
        }
    }
    if (node.operation.operator.same(opShiftRightUnsigned)) {
        return logicalRight(frame.tree, node.operation, left, right);
    }
    const op = arithmetic(node.operation);
    return op === null ? null : frame.expression(new Binary(left, op, right));
}

function writeNegate(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    const value = operand(frame, page, node.value);
    return frame.expression(new Negated(value));
}

function comparisonOperand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    const saved = use.save;
    const source = page.body.expression(use.expression);
    const kind: borrow<PublishedExpression> = source.kind;
    const global = is<Read>(kind) && !is<BindingRef>(kind.root);
    if ((saved !== null && !global) || use.convert !== null || !is<CopyValue>(use.access)) {
        const native = operand(frame, page, use);
        return frame.tree.isReference(native) ? frame.tree.dereference(native) : native;
    }
    const value = writeExpression(frame, page, use);
    if (value === null) {
        throw new Error("Missing Rust comparison operand");
    }
    proceed(frame, page, use.observe);
    let place = readAddress(frame, page, use, value) ? frame.tree.dereference(value) : value;
    if (saved !== null) {
        // A module item is stable across the other operand. Store its address
        // rather than attempting to move a non-Copy value out of a static.
        const loan = frame.expression(new Address(place, false, true));
        const staged = save(frame, page, saved, loan);
        place = frame.tree.dereference(staged);
    }
    if (!samePoint(use.observe, use.handoff)) {
        proceed(frame, page, use.handoff);
    }
    return place;
}

function writeCompare(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    if (identity(page.program, page.body.expression(node.left.expression).type)) {
        const first = operand(frame, page, node.left);
        const second = operand(frame, page, node.right);
        const equal = sameObject(frame, first, second);
        return node.relation.same(relationEqual) ? equal : frame.expression(new Negated(equal));
    }
    const left = comparisonOperand(frame, page, node.left);
    const right = comparisonOperand(frame, page, node.right);
    const a = compared(frame, page, node.left, left, right);
    const b = compared(frame, page, node.right, right, left);
    return frame.expression(new Binary(a, relation(node.relation), b));
}

function writePrefix(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const value = writeUse(frame, page, rowAt(node.effects, i), null);
        if (value !== null) {
            discard(frame, value);
        }
    }
    return writeUse(frame, page, node.result, null);
}

export function writeKeys(frame: mut<Frame>, page: Source, item: Arm<Use>, index: uint32): ExpressionId {
    if (index === rowCount(item.keys)) {
        return frame.expression(new Truth(false));
    }
    frame.begin();
    const key = rowAt(item.keys, index);
    const at = key.decision;
    const formed = operand(frame, page, key);
    const compare = tested(frame, page, at, formed);
    let test = compare;
    if (index + 1 < rowCount(item.keys)) {
        const hit = frame.expression(new Truth(true));
        const remaining = writeKeys(frame, page, item, index + 1);
        test = shortCircuit(frame, compare, hit, remaining, true);
    }
    if (item.decision !== null) {
        test = afterValue(frame, page, test, at);
    }
    const prefix = frame.end();
    return prefix.count === 0 ? test : frame.expression(new TailValue(prefix, test));
}

function writeConditional(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
): ExpressionId | null {
    const condition = operand(frame, page, node.test);
    const at = node.test.decision;
    const formed = frame.crossValue(at, condition, false);
    const test = tested(frame, page, at, formed);
    const yesRuns = page.body.expression(node.yes.expression).reachable;
    if (yesRuns !== page.body.expression(node.no.expression).reachable) {
        // The test is settled, so there is no choice to write.
        discard(frame, test);
        const value = yesRuns
            ? armValue(frame, page, node.yes, node.installs.yes, id)
            : armValue(frame, page, node.no, node.installs.no, id);
        return afterValue(frame, page, value, at);
    }
    frame.openChoice();
    enterDecision(frame, at, test, null);
    lendArms(frame, node);
    const yes = arm(frame, page, node.yes, node.installs.yes, id);
    const no = arm(frame, page, node.no, node.installs.no, id);
    const type = page.body.expression(id).type;
    const result = sameForm(frame, page, node, type, new IfValue(test, yes, no));
    frame.closedPatterns.insert(test.position, 0, 1);
    frame.closeChoice();
    return afterValue(frame, page, result, at);
}

function writeShortCircuit(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    const condition = operand(frame, page, node.left);
    const at = node.left.decision;
    const formed = frame.crossValue(at, condition, false);
    const test = tested(frame, page, at, formed);
    frame.openChoice();
    enterDecision(frame, at, test, null);
    const yes = node.decisive
        ? decisiveArm(frame, page, true, node.installs.yes)
        : arm(frame, page, node.right, node.installs.yes, id);
    const no = node.decisive
        ? arm(frame, page, node.right, node.installs.no, id)
        : decisiveArm(frame, page, false, node.installs.no);
    frame.closedPatterns.insert(test.position, 0, 1);
    frame.closeChoice();
    const result = shortCircuit(frame, test, yes, no, node.decisive);
    return afterValue(frame, page, result, at);
}

function writeCoalesce(frame: mut<Frame>, page: Source, consumer: Use, node: Coalesce<Use>): ExpressionId | null {
    const id = consumer.expression;
    const source = page.body.expression(node.left.expression).type;
    const inner = optionalPayload(page.program, source);
    const target = page.body.expression(id).type;
    const keep = source.same(target) && !absence(page.program, source) && nullable(page.program, source);
    const lend = !keep && inner !== null && consumer.mode.read() && page.layout.pointer(inner, readPassing);
    const whole = keep && frame.wholeInputs.lookup(id.position, 0) !== null;
    if (whole) {
        frame.wholeInputs.insert(node.left.expression.position, 0, 1);
    }
    const left = operand(frame, page, node.left);
    const acquire = node.acquire;
    let test = coalesceTest(frame, page, consumer, node, left);
    const at = node.left.decision;
    const formed = frame.crossValue(at, test, false);
    test = tested(frame, page, at, formed);
    if (!absence(page.program, source) && !nullable(page.program, source)) {
        // The left operand is never null. A value without a place goes on itself instead of the loan for a test.
        const lent = frame.tree.expressionAt(left);
        const bare = consumer.mode.owned() && is<Address>(lent) && projectionPlace(page, node.left) === null;
        const acquired = afterValue(frame, page, bare && is<Address>(lent) ? lent.place : left, acquire);
        const result = afterValue(frame, page, acquired, node.installs.yes);
        return afterValue(frame, page, result, at);
    }
    if (inner === null && !absence(page.program, source) && !source.same(target)) {
        // The result is another enumeration, so each present arm is delivered into it.
        const loan = storedView(frame, page, node.left);
        const held = is<Variable>(frame.tree.expressionAt(test)) ? null : frame.fresh();
        if (held !== null) {
            frame.statement(new Hold(held, test));
        }
        const origin = held === null ? test : frame.tree.read(held);
        let tags = new IdList<VariantPath>();
        tags.append(frame.tree.tags.add(new VariantPath("", false, "")));
        const absent = frame.tree.tags.run(tags);
        const missing = frame.expression(new Matches(origin, absent));
        frame.openChoice();
        const none = arm(frame, page, node.fallback, node.installs.no, id);
        frame.begin();
        if (acquire !== null) {
            proceed(frame, page, acquire);
        }
        const read = consumer.mode.read();
        const present = convertUnion(frame, page, new ArmSource(source, origin, loan, false), target, read);
        const complete = afterValue(frame, page, present, node.installs.yes);
        const before = frame.end();
        const some = before.count === 0 ? complete : frame.expression(new TailValue(before, complete));
        frame.closeChoice();
        const chosen = frame.expression(new IfValue(missing, none, some));
        return afterValue(frame, page, chosen, at);
    }
    frame.openChoice();
    frame.begin();
    if (acquire !== null) {
        proceed(frame, page, acquire);
    }
    const installed = node.installs.yes;
    if (installed !== null) {
        proceed(frame, page, installed);
    }
    const present = frame.end();
    const owner = node.fallback.save;
    if (lend && owner !== null) {
        frame.lendArm(owner);
    }
    const other = arm(frame, page, node.fallback, node.installs.no, id);
    const fallback = whole ? other : lentFallback(frame, page, consumer, node, other);
    frame.closeChoice();
    let choice = new IfValue(test, null, fallback);
    if (present.count !== 0) {
        choice.present = present;
    }
    choice.keepOption = keep;
    const result = frame.expression(choice);
    return afterValue(frame, page, result, at);
}

function writeConstruct(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Construct<Use>): ExpressionId | null {
    const type = page.body.expression(id).type;
    const kind = page.program.types.kind(type);
    if (kind.same(kindList)) {
        return listLiteral(frame, page, id, node);
    }
    const complete = buildsAll(page, node);
    const direct = complete && kind.same(kindArray) && directSequence(frame, page, node);
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldInput<Use>>(part)) {
            if (direct) {
                frame.begin();
                const item = operand(frame, page, part.value);
                const value = sequenceItem(frame, page, node.receiver, part, item);
                const name = frame.part(page, node.receiver, part.position);
                frame.tree.substitute(name, value);
                continue;
            }
            const value = operand(frame, page, part.value);
            if (!arrives(page, part.value)) {
                return neverBuilt(frame, value);
            }
            if (complete || !frame.tree.quiet(value)) {
                installField(frame, page, node.receiver, part, value);
            } else {
                // The object never exists. A part without an effect is not worth a name.
                proceed(frame, page, part.install);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = operand(frame, page, part.source);
            if (!arrives(page, part.source)) {
                return neverBuilt(frame, value);
            }
            appendRange(frame, page, node.receiver, part, value);
        } else {
            const value = operand(frame, page, part.source);
            if (!arrives(page, part.source)) {
                return neverBuilt(frame, value);
            }
            installGroup(frame, page, part, value);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                const installed = operand(frame, page, field.value);
                installField(frame, page, node.receiver, field, installed);
            }
        }
    }
    const result = completeReceiver(frame, page, node.receiver);
    proceed(frame, page, node.complete);
    return result;
}

// The first part stays in the place that grows. Its events take their course without a copy.
function keepFirst(frame: mut<Frame>, page: Source, use: Use): void {
    const value = writeExpression(frame, page, use);
    if (value !== null) {
        growFrom(frame, value);
    }
    proceed(frame, page, use.observe);
    if (!samePoint(use.observe, use.handoff)) {
        proceed(frame, page, use.handoff);
    }
}

function writeInterpolate(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    const grows = growsText(frame, page, id, node);
    let parts = new IdList<TemplatePart>();
    let added = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const child = rowAt(node.parts, i);
        if (grows !== growsNot && i === 0) {
            keepFirst(frame, page, child);
            continue;
        }
        let value = operand(frame, page, child);
        const type = page.body.expression(child.expression).type;
        const kind = page.program.types.storageKind(type);
        value = shownPart(frame, kind, value, grows === growsNot && child.save === null);
        if (grows !== growsNot) {
            added.append(textPart(frame, value, kind.same(kindString), i + 1 === rowCount(node.parts)));
            continue;
        }
        const maximum = bound(kind);
        parts.append(frame.tree.templateParts.add(new TemplatePart(value, maximum)));
    }
    if (grows !== growsNot) {
        return growText(frame, page, node, grows, added);
    }
    const template = new Template(frame.tree.templateParts.run(parts));
    return frame.expression(template);
}

function writeFunctionValue(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
): ExpressionId | null {
    const target = node.functionId;
    const type = page.body.expression(id).type;
    const forms = new Forms(page.program, page.layout);
    if (!is<Id<ClosureKey>>(target)) {
        const item = plain(forms, type, target);
        if (!item.form.pointer) {
            frame.tree.usage.plain(item.alias);
        }
        return frame.expression(item);
    }
    const facts: borrow<Facts> = page.layout.selection.facts;
    const index = facts.bodies.closure(target);
    const effect = invocationEffect(forms, page.layout.selection.body(index, new Host()));
    const count = page.program.types.parameterCount(type);
    const arity = new Arity(count, facts.needsExecutorValue(type), facts.needsExecutor(index));
    let form =
        page.layout.environments.transfers.lookup(target.position, 0) !== null
            ? new ArrowForm(true, "once", false, true, false)
            : page.layout.arrow(page.program, type);
    form.independent = !form.once && page.layout.environments.independent(type, index);
    const entry = new Arrow(arrowPath(type), closureName(target), arity, effect, form);
    if (rowCount(node.captures) === 0) {
        if (frame.directRecord(id)) {
            // Every use calls it, so the native function itself is the value.
            const path = page.layout.routines.closure(target);
            const native = new ArrowForm(true, "pointer", false, false, false);
            return frame.expression(new Arrow(arrowPath(type), path, new Arity(count, false, false), true, native));
        }
        if (!form.pointer && !form.independent && !form.once && !form.job) {
            frame.tree.usage.plain(entry.alias);
        }
        return frame.expression(entry);
    }
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const use = rowAt(node.captures, i);
        const slot = rowAt(page.layout.selection.environment(target), i);
        const supplied = operand(frame, page, use);
        const capture = deliverUnion(frame, page, use, supplied, slot.type);
        const value = captureSlot(page.layout.selection, target, i) ? frame.expression(new Optional(capture)) : capture;
        fields.append(frame.tree.initializers.add(new Initializer(captureName(forms, target, i), value)));
    }
    const name = environmentName(target);
    const parts = frame.tree.initializers.run(fields);
    const object = frame.expression(new ObjectValue(concat("crate::tsonic_types::", name), parts, false, null, null));
    if (frame.directRecord(id)) {
        return object;
    }
    if (!form.once) {
        frame.tree.usage.name(entry.alias);
        frame.tree.usage.store(name);
    }
    return frame.expression(new Captured(entry, name, object, form.group === null));
}

function writeCall(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    node: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    const id = use.expression;
    const arms = frame.arms.count();
    const value = rawCall(frame, page, node, future);
    if (value === null) {
        return null;
    }
    if (!page.layout.lifetime(page.body.expression(id).type) && !readAddress(frame, page, use, value)) {
        frame.releaseArms(arms);
    }
    const kind = page.program.types.kind(page.body.expression(id).type);
    const answer = checkedValue(frame, page, node.invoke, value, kind.same(kindVoid));
    if (answer === null) {
        return null;
    }
    const plain = future || kind.same(kindVoid) || kind.same(kindNever);
    const checked = plain ? answer : resultUnion(frame, page, node, page.body.expression(id).type, answer);
    const invocation = eventAt(page.body, node.invoke);
    const answers = outcomesAt(page.body, invocation, frame.context);
    const completed: borrow<Outcome | null> = answers.completed;
    if (is<Impossible>(completed)) {
        written(frame, page, invocation, signalCompleted, completed);
    }
    if (kind.same(kindNever)) {
        return frame.expression(new Absurd(checked));
    }
    const saved = use.save;
    if (saved !== null && samePoint(use.observe, node.invoke)) {
        // The completion can release this very home. There is no second observation.
        const type = page.body.binding(saved).type;
        if (use.discarded && !page.layout.ends(type) && !page.layout.releasing.throws(type)) {
            let effect = new Evaluate(checked);
            effect.mustUse = nullable(page.program, type) || absence(page.program, type);
            frame.statement(effect);
        } else {
            bindValue(frame, page, saved, checked, false);
        }
        proceed(frame, page, node.invoke);
        if (!samePoint(use.handoff, node.invoke)) {
            proceed(frame, page, use.handoff);
        }
        return null;
    }
    if (continues(frame, page, invocation) && !answers.completesReceiver) {
        if (answers.delivered !== null && is<Path>(completed)) {
            handled(frame, page, invocation, signalCompleted, nativeSignal);
        }
        return checked;
    }
    if (kind.same(kindVoid)) {
        frame.statement(new Evaluate(checked));
        proceed(frame, page, node.invoke);
        return null;
    }
    const result = frame.fresh();
    frame.statement(new Hold(result, checked));
    proceed(frame, page, node.invoke);
    return frame.tree.read(result);
}

function writeStart(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    const task = operand(frame, page, node.task);
    return node.background ? frame.expression(new Launch(task, 0, new DetachTask(), null, false)) : task;
}

// A direct call borrowing parent storage stays inside its pinned continuation.
export function directFuture(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const selected = page.body.expression(use.expression);
    const kind: borrow<PublishedExpression> = selected.kind;
    if (selected.reachable && is<Call<Use, Invocation>>(kind) && !kind.target.retainsTask) {
        const producer = taskBody(frame, page, kind);
        if (producer === null) {
            return null;
        }
        const future = writeCall(frame, page, use, kind, true);
        const cut = frame.boundary;
        if (future !== null && is<Point>(cut) && sameNode(cut.node, use.handoff.node)) {
            const child = page.layout.selection.body(producer, kind.target.domain);
            const taskForm = child.form;
            // A task that keeps a loan over its own wait. A ready task has read its inputs already.
            const keeps = child.canSuspend && is<Task>(taskForm) && taskForm.prefix === null;
            if (keeps && callerLoan(page.program, page.layout, child)) {
                frame.crossValue(cut, future, true);
            }
        }
        const task = finishUse(frame, page, use, future, null);
        if (task === null) {
            throw new Error("Missing direct task producer");
        }
        return task;
    }
    return null;
}

function writeWait(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    const future = directFuture(frame, page, node.task);
    const task = future === null ? operand(frame, page, node.task) : future;
    const supplied = frame.crossValue(node.waiting.point, task, false);
    const value = awaitValue(frame, page, node.waiting, supplied, future !== null);
    return value !== null && page.program.types.kind(page.body.expression(id).type).same(kindNever)
        ? frame.expression(new Absurd(value))
        : value;
}

function arm(frame: mut<Frame>, page: Source, use: Use, install: Point | null, result: ExpressionRef): ExpressionId {
    frame.begin();
    const value = armValue(frame, page, use, install, result);
    const block = frame.end();
    return block.count === 0 ? value : frame.expression(new TailValue(block, value));
}

function armValue(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    install: Point | null,
    result: ExpressionRef,
): ExpressionId {
    const whole = frame.wholeInputs.lookup(result.position, 0) !== null;
    if (whole && use.mode.read()) {
        frame.wholeInputs.insert(use.expression.position, 0, 1);
    }
    const answer = writeUse(frame, page, use, install);
    let value: ExpressionId;
    if (answer === null) {
        if (!page.program.types.kind(page.body.expression(use.expression).type).same(kindVoid)) {
            throw new Error("Missing selected choice value");
        }
        const elements = frame.tree.expressions.run(new IdList<Expression>());
        value = frame.expression(new Tuple(elements));
    } else {
        const source = page.body.expression(use.expression);
        const target = page.body.expression(result).type;
        const converted =
            !source.reachable || page.program.types.kind(source.type).same(kindNever)
                ? answer
                : whole
                  ? wholeArm(frame, page, use, answer, target)
                  : deliverUnion(frame, page, use, answer, target);
        value = afterValue(frame, page, converted, install);
    }
    return value;
}

function listLiteral(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Construct<Use>): ExpressionId {
    const grows = growsAt(frame, page, id, node);
    const direct = grows === growsNot && directSequence(frame, page, node);
    let tail: ExpressionId | null = null;
    let spread = spreadList;
    let prefix = new IdList<Expression>();
    let open = false;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldInput<Use>>(part)) {
            if (direct) {
                frame.begin();
                const item = operand(frame, page, part.value);
                prefix.append(sequenceItem(frame, page, node.receiver, part, item));
                continue;
            }
            const value = operand(frame, page, part.value);
            if (open) {
                installField(frame, page, node.receiver, part, value);
            } else {
                const type = page.body.binding(node.receiver).type;
                const element = page.program.types.argument(type, 0);
                const delivered = deliverUnion(frame, page, part.value, value, element);
                // A later item that fails ends a saved owner itself, so the list takes that owner at the end.
                const own = savedOwner(frame, part.value, delivered);
                prefix.append(own ? delivered : heldItem(frame, page, element, delivered));
                proceed(frame, page, part.install);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = operand(frame, page, part.source);
            if (grows !== growsNot && i === 0) {
                growFrom(frame, value);
                proceed(frame, page, part.install);
                continue;
            }
            if (grows !== growsNot && !open && i + 1 === rowCount(node.parts)) {
                tail = value;
                spread = rangeCall(page, part);
                proceed(frame, page, part.install);
                continue;
            }
            let source = value;
            if (!open) {
                source = rangeSource(frame, page, part, value);
                openList(frame, node.receiver, part, source, grows === growsNot ? prefix : new IdList<Expression>());
                open = true;
            }
            appendRange(frame, page, node.receiver, part, source);
        } else {
            throw new Error("A list receiver has a record field group");
        }
    }
    proceed(frame, page, node.complete);
    if (grows !== growsNot) {
        const values = open ? frame.local(node.receiver) : tail;
        return growList(frame, grows, prefix, values, spread);
    }
    if (open) {
        return frame.local(node.receiver);
    }
    const literal = new Vector(frame.tree.expressions.run(prefix), false);
    return frame.expression(literal);
}

export function prepareCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    const callee: borrow<Use | null> = call.callee;
    const dest = callee === null ? frame.expression(new Truth(false)) : operand(frame, page, callee);
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null) {
        prepareInput(frame, page, call, 0, receiver);
        values.append(operand(frame, page, receiver));
    }
    let holdsOwner = receiver !== null && is<MoveValue>(receiver.access) && receiver.save !== null;
    let through: uint32 | null = null;
    if (receiver !== null && is<Deferred>(receiver.activation)) {
        through = receiver.activation.child.position;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const use = rowAt(call.inputs, i);
        prepareInput(frame, page, call, receiver === null ? i : i + 1, use);
        const value = operand(frame, page, use);
        const laterValue =
            through !== null &&
            (!is<Lend>(use.access) || (is<Immediate>(use.activation) && !constantElement(page, use)));
        const literal = !use.literalLoanEscapes && is<Literal>(page.body.expression(use.expression).kind);
        const copy = i + 1 < rowCount(call.inputs) && is<Cloned>(frame.tree.expressionAt(value));
        const placed = page.body.place(use) !== null;
        const beforeMove =
            holdsOwner &&
            !use.mode.mutable() &&
            (!placed || (use.mode.read() && directBase(frame, value, false) === null));
        const waits = copy || laterValue || beforeMove;
        if (use.save === null && !literal && waits) {
            const direct =
                (placed || !use.mode.mutable()) &&
                (directInput(frame, call, values, use, value) ||
                    (!copy && !holdsOwner && !use.mode.mutable() && apart(page, call, values.count(), use)));
            const input = direct && !use.mode.mutable() ? value : heldInput(frame, page, use, value);
            if (direct) {
                values.append(input);
            } else {
                const name = inputHome(frame.tree, input);
                frame.origins.add(name, use.expression);
                frame.statement(new Hold(name, input));
                values.append(frame.tree.read(name));
            }
        } else {
            values.append(value);
        }
        if (is<MoveValue>(use.access) && use.save !== null) {
            holdsOwner = true;
        }
        if (through !== null && through === use.expression.position) {
            through = null;
        }
        if (is<Deferred>(use.activation)) {
            through = use.activation.child.position;
        }
    }
    return dest;
}

export function rawCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    let values = new IdList<Expression>();
    const target = prepareCall(frame, page, call, values);
    const bounds = call.bounds;
    if (bounds !== null) {
        const event = eventAt(page.body, bounds);
        checkBound(frame, page, event, values.at(0));
        proceed(frame, page, bounds);
    }
    handoff(frame, page, call, values);
    const value = invoke(frame, page, call, target, values);
    if (value === null) {
        return null;
    }
    const producer = taskBody(frame, page, call);
    if (future) {
        return producer !== null && ownCircle(page, producer) ? pinned(frame, value) : value;
    }
    let result: ExpressionId = value;
    if (producer !== null) {
        const selected = page.layout.selection.body(producer, call.target.domain);
        const payload = page.program.types.argument(selected.signature.result.type, 0);
        result = frame.expression(new Launch(value, page.layout.releasePolicy(payload), new StartTask(), null, false));
    }
    if (call.target.retainsTask) {
        frame.tree.usage.invoke("crate::tsonic_driver::retain");
        return frame.expression(new Launch(result, 0, new RetainTask(), null, producer === null && call.target.fails));
    }
    return result;
}
