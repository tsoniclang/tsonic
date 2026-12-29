import { ReserveList, PushItem } from "../../tree/statement.js";
import { Variable } from "../../tree/expression.js";
import { test, widen } from "../values/union.js";
import { view } from "../values/view.js";
import { zeroArray } from "../values/array.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { type ClosureKey } from "@core/storage/key";
import { CallableConstant } from "@core/storage/constant";
import { BindingRef } from "@core/bodies/structure";
import {
    Field as Member,
    SharedField,
    ThroughLoan,
    ArmValue,
    Initializer as FieldInput,
    AppendRange,
} from "@core/bodies/expressions";
import { Path, Finish, Raise, Lend, Immediate } from "@program/targets/control/events";
import { NoWork } from "@program/targets/control/cleanup";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import {
    Binary,
    Negated,
    Truth,
    IfValue,
    TailValue,
    Field,
    Global,
    Element,
    Load,
    Matches,
    type VariantPath,
    type Expression,
    FunctionValue as Arrow,
    Captured,
    Initializer,
    ObjectValue,
    Template,
    TemplatePart,
    Launch,
    Fallible,
    Vector,
} from "../../tree/expression.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { Arity } from "../../tree/type.js";
import { localField, identity } from "../../layout/class.js";
import { fieldPath } from "../../layout/packed.js";
import { environmentName } from "../../layout/environment.js";
import { closureName, arrowPath } from "../../selection/names.js";
import { concat } from "../../platform/format.js";
import { Forms } from "../types/typing.js";
import { plain, invocationEffect } from "../adapters/plain.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { placeText } from "../frame/link.js";
import { applyChanges } from "../cleanup/ends.js";
import { depart } from "../statements/exits.js";
import { ArmSource, common, selectArm, pack } from "../values/arm.js";
import { tag } from "../values/union.js";
import { constant, zeros } from "../values/constant.js";
import { convert, relation, single, checked, arithmetic } from "../values/number.js";
import { bound } from "../values/text.js";
import { awaitValue } from "../suspension/resume.js";
import { prepareCall, handoff, invoke } from "./calls.js";
import { installField, installGroup, appendRange, completeReceiver } from "./construction.js";
import { save, observe } from "./places.js";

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
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";

export function operand(frame: mut<Frame>, use: Use): ExpressionId {
    const value = writeUse(frame, use);
    if (value === null) throw new Error("Selected operand has no Rust value");
    return value;
}
export function writeUse(frame: mut<Frame>, use: Use): ExpressionId | null {
    const child = writeExpression(frame, use.expression);
    if (child === null) return null;
    const value = observe(frame, use, child);
    const temporary = use.save;
    const delivered = temporary === null ? value : save(frame, temporary, value);
    if (use.observe.phase !== use.handoff.phase) applyChanges(frame, eventAt(frame.body, use.handoff).changes);
    return delivered;
}

export function writeExpression(frame: mut<Frame>, id: ExpressionRef): ExpressionId | null {
    const node = frame.body.expression(id).kind;
    if (is<Literal>(node)) return writeLiteral(frame, id, node);
    if (is<Read>(node)) return writeRead(frame, id, node);
    if (is<Projection<Use>>(node)) return writeProjection(frame, id, node);
    if (is<TypeTest<Use>>(node)) return writeTypeTest(frame, id, node);
    if (is<Cast<Use>>(node)) return writeCast(frame, id, node);
    if (is<Scalar<Use>>(node)) return writeScalar(frame, id, node);
    if (is<Negate<Use>>(node)) return writeNegate(frame, id, node);
    if (is<Compare<Use>>(node)) return writeCompare(frame, id, node);
    if (is<Prefix<Use>>(node)) return writePrefix(frame, id, node);
    if (is<Conditional<Use>>(node)) return writeConditional(frame, id, node);
    if (is<ShortCircuit<Use>>(node)) return writeShortCircuit(frame, id, node);
    if (is<Coalesce<Use>>(node)) return writeCoalesce(frame, id, node);
    if (is<Construct<Use>>(node)) return writeConstruct(frame, id, node);
    if (is<Fill>(node)) return writeFill(frame, id, node);
    if (is<Interpolate<Use>>(node)) return writeInterpolate(frame, id, node);
    if (is<FunctionValue<Use>>(node)) return writeFunctionValue(frame, id, node);
    if (is<Call<Use, Invocation>>(node)) return writeCall(frame, id, node);
    if (is<Start<Use>>(node)) return writeStart(frame, id, node);
    return writeWait(frame, id, node);
}

function writeLiteral(frame: mut<Frame>, id: ExpressionRef, node: Literal): ExpressionId | null {
    return constant(frame.link.tree, new Forms(frame.link.program, frame.link.layout), node.constant);
}

function writeRead(frame: mut<Frame>, id: ExpressionRef, node: Read): ExpressionId | null {
    const root = node.root;
    if (is<BindingRef>(root)) return frame.local(root);
    return frame.expression(new Global(root.position, false, frame.link.layout.lazyConstants.at(root.position) !== 0));
}

function writeProjection(frame: mut<Frame>, id: ExpressionRef, node: Projection<Use>): ExpressionId | null {
    const value = operand(frame, node.base);
    const type = frame.body.expression(node.base.expression).type;
    const part = node.part;
    const forms = new Forms(frame.link.program, frame.link.layout);
    if (is<Member>(part)) {
        const name = fieldPath(frame.link.program, frame.link.layout.fields, type, part.position);
        return frame.expression(new Field(value, name));
    }
    if (is<ThroughLoan>(part)) return frame.expression(new Load(value, true));
    const owner = new ArmSource(type, value, node.base.mode.read(), node.base.mode.mutable());
    if (is<ArmValue>(part)) return selectArm(frame.link.tree, forms, owner, part.type);
    if (is<SharedField>(part)) return common(frame.link.tree, forms, owner, part);
    const index = operand(frame, part.selector);
    const fixed = frame.link.program.types.kind(type).same(kindArray);
    const result = frame.expression(new Element(value, index, node.base.mode.mutable(), null, fixed));
    return checkedValue(frame, id, result);
}

function writeTypeTest(frame: mut<Frame>, id: ExpressionRef, node: TypeTest<Use>): ExpressionId | null {
    const value = operand(frame, node.value);
    return test(frame, node, value);
}

function writeCast(frame: mut<Frame>, id: ExpressionRef, node: Cast<Use>): ExpressionId | null {
    const value = operand(frame, node.value);
    const expression = frame.body.expression(id);
    const numeric = node.numeric;
    if (numeric !== null) {
        const place = placeText(frame.link.program, expression.site);
        const result = convert(frame.link.tree, numeric, value, place, hasCheck(frame, id));
        return result === null ? null : checkedValue(frame, id, result);
    }
    if (node.delivery !== null) return view(frame, node, value);
    return widen(frame, node, value, expression.type);
}

function writeScalar(frame: mut<Frame>, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    const left = operand(frame, node.left);
    const input = node.right;
    if (input === null) return single(frame.link.tree, node.operation, left);
    const right = operand(frame, input);
    if (hasCheck(frame, id)) {
        const site = placeText(frame.link.program, frame.body.expression(id).site);
        const result = checked(frame.link.tree, node.operation, left, right, site);
        if (result !== null) return checkedValue(frame, id, result);
    }
    const op = arithmetic(node.operation);
    return op === null ? null : frame.expression(new Binary(left, op, right));
}

function writeNegate(frame: mut<Frame>, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    const value = operand(frame, node.value);
    return frame.expression(new Negated(value));
}

function writeCompare(frame: mut<Frame>, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    const left = operand(frame, node.left);
    const right = operand(frame, node.right);
    return frame.expression(new Binary(left, relation(node.relation), right));
}

function writePrefix(frame: mut<Frame>, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const value = writeUse(frame, rowAt(node.effects, i));
        if (value !== null) frame.statement(new Evaluate(value));
    }
    return writeUse(frame, node.result);
}

function writeConditional(frame: mut<Frame>, id: ExpressionRef, node: Conditional<Use>): ExpressionId | null {
    const test = operand(frame, node.test);
    const yes = arm(frame, node.yes);
    const no = arm(frame, node.no);
    return frame.expression(new IfValue(test, yes, no));
}

function writeShortCircuit(frame: mut<Frame>, id: ExpressionRef, node: ShortCircuit<Use>): ExpressionId | null {
    const test = operand(frame, node.left);
    const decisive = frame.expression(new Truth(node.decisive));
    const right = arm(frame, node.right);
    return frame.expression(new IfValue(test, node.decisive ? decisive : right, node.decisive ? right : decisive));
}

function writeCoalesce(frame: mut<Frame>, id: ExpressionRef, node: Coalesce<Use>): ExpressionId | null {
    const test = operand(frame, node.left);
    const fallback = arm(frame, node.fallback);
    return frame.expression(new IfValue(test, null, fallback));
}

function writeConstruct(frame: mut<Frame>, id: ExpressionRef, node: Construct<Use>): ExpressionId | null {
    const type = frame.body.expression(id).type;
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindList)) return listLiteral(frame, node);
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldInput<Use>>(part)) {
            const value = operand(frame, part.value);
            installField(frame, node.receiver, part, value);
        } else if (is<AppendRange<Use>>(part)) {
            const value = operand(frame, part.source);
            appendRange(frame, node.receiver, part, value);
        } else {
            const value = operand(frame, part.source);
            installGroup(frame, part, value);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                const installed = operand(frame, field.value);
                installField(frame, node.receiver, field, installed);
            }
        }
    }
    const result = completeReceiver(frame, node.receiver);
    applyChanges(frame, eventAt(frame.body, node.complete).changes);
    return result;
}

function writeFill(frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    return zeroArray(frame, node, frame.body.expression(id).type);
}

function writeInterpolate(frame: mut<Frame>, id: ExpressionRef, node: Interpolate<Use>): ExpressionId | null {
    let parts = new IdList<TemplatePart>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const child = rowAt(node.parts, i);
        const value = operand(frame, child);
        const type = frame.body.expression(child.expression).type;
        const maximum = bound(frame.link.program.types.kind(type));
        parts.append(frame.link.tree.templateParts.add(new TemplatePart(value, maximum)));
    }
    return frame.expression(new Template(frame.link.tree.templateParts.run(parts)));
}

function writeFunctionValue(frame: mut<Frame>, id: ExpressionRef, node: FunctionValue<Use>): ExpressionId | null {
    const target = node.functionId;
    const type = frame.body.expression(id).type;
    const forms = new Forms(frame.link.program, frame.link.layout);
    if (!is<Id<ClosureKey>>(target)) return frame.expression(plain(forms, new CallableConstant(type, target)));
    const facts = frame.link.layout.selection.facts;
    const index = facts.bodies.closure(target);
    const effect = invocationEffect(forms, frame.link.program.closure(target), index);
    const arity = new Arity(
        frame.link.program.types.parameterCount(type),
        facts.needsExecutorValue(type),
        facts.needsExecutor(index),
    );
    const form = frame.link.layout.arrow(frame.link.program, type);
    const entry = new Arrow(arrowPath(type), closureName(target), arity, effect, form);
    if (rowCount(node.captures) === 0) return frame.expression(entry);
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const capture = operand(frame, rowAt(node.captures, i));
        fields.append(frame.link.tree.initializers.add(new Initializer(localField(i), capture)));
    }
    const name = environmentName(target);
    const object = frame.expression(
        new ObjectValue(concat("crate::tsonic_types::", name), frame.link.tree.initializers.run(fields), false),
    );
    return frame.expression(new Captured(entry, name, object, frame.link.layout.environments.local(index)));
}

function writeCall(frame: mut<Frame>, id: ExpressionRef, node: Call<Use, Invocation>): ExpressionId | null {
    let values = new IdList<Expression>();
    const target = prepareCall(frame, frame.body.expression(id), node, values);
    handoff(frame, node, values);
    const value = invoke(frame, node, target, values);
    return value === null ? null : checkedValue(frame, id, value);
}

function writeStart(frame: mut<Frame>, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    const task = operand(frame, node.task);
    const policy = frame.link.layout.releasePolicy(frame.body.expression(id).type);
    const started = frame.expression(new Launch(task, policy, "start", null));
    return node.background ? frame.expression(new Launch(started, 0, "detach", null)) : started;
}

function writeWait(frame: mut<Frame>, id: ExpressionRef, node: Wait<Use, Suspension>): ExpressionId | null {
    const task = operand(frame, node.task);
    return awaitValue(frame, node.waiting, task);
}

function arm(frame: mut<Frame>, use: Use): ExpressionId {
    frame.begin();
    const value = operand(frame, use);
    const block = frame.end();
    if (block.count === 0) return value;
    return frame.expression(new TailValue(block, value));
}
function checkedValue(frame: mut<Frame>, id: ExpressionRef, value: ExpressionId): ExpressionId {
    const events = frame.body.expression(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!event.reachable) continue;
        const outcome = outcomesAt(event, frame.context).failed;
        if (!is<Path>(outcome)) continue;
        const exit = outcome.transfer;
        const entry = rowAt(frame.cleanup.entries, exit.entry.position);
        if (
            is<Finish>(exit.arrival) &&
            is<Raise>(exit.pending.reason) &&
            is<NoWork>(entry.start) &&
            rowCount(exit.changes) === 0
        )
            return value;
        frame.begin();
        depart(frame, exit);
        const failed = frame.end();
        return frame.expression(new Fallible(value, failed));
    }
    return value;
}
function hasCheck(frame: Frame, id: ExpressionRef): boolean {
    const events = frame.body.expression(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (event.reachable && event.check !== null) return true;
    }
    return false;
}

function listLiteral(frame: mut<Frame>, node: Construct<Use>): ExpressionId {
    let prefix = new IdList<Expression>();
    let open = false;
    const receiver = frame.name(node.receiver);
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldInput<Use>>(part)) {
            const value = operand(frame, part.value);
            if (open) installField(frame, node.receiver, part, value);
            else {
                const saved = frame.fresh();
                frame.statement(new Hold(saved, value));
                prefix.append(frame.link.tree.read(saved));
                applyChanges(frame, eventAt(frame.body, part.install).changes);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = operand(frame, part.source);
            let source = value;
            if (!open) {
                if (!is<Variable>(frame.link.tree.expressions.at(value)) && part.source.place === null) {
                    const saved = frame.fresh();
                    frame.statement(new Hold(saved, value));
                    source = frame.link.tree.read(saved);
                }
                frame.statement(new ReserveList(receiver, source, prefix.count() + part.remaining));
                const target = frame.local(node.receiver);
                for (let j: uint32 = 0; j < prefix.count(); j += 1) frame.statement(new PushItem(target, prefix.at(j)));
                open = true;
            }
            appendRange(frame, node.receiver, part, source);
        } else throw new Error("A list receiver has a record field group");
    }
    applyChanges(frame, eventAt(frame.body, node.complete).changes);
    if (open) return frame.local(node.receiver);
    return frame.expression(new Vector(frame.link.tree.expressions.run(prefix), false));
}
