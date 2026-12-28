import type { FrameName } from "../../selection/frames.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { kindMatch } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAddress, runtimeEndnative, runtimeEndsequence, runtimeEndsequencelooped, runtimeFailure, runtimeHeadat, runtimeMatches, runtimeNextnative, runtimeNextitem,
    runtimeNextitemlooped, runtimeRequestframe, runtimeRequests, runtimeUnreached, runtimeWalking } from "../../runtime/catalog.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { copyNever, ElementTrait, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { type Parameter, conventionEnd, Outcome, type Type } from "../../tree/type.js";
import { applied, applied2, runtimeCall, runtimeCalls } from "../adapters/apply.js";
import { structForm } from "../releases/ending.js";
import { binary, type ExpressionId, integer, invoke, invoke0, member, reference, take } from "../frame/expression.js";
import { Consumer } from "./traversal.js";
import type { Link } from "../frame/link.js";
import { frameTypeAt, inputsType, loopParameter, typeOf1, valueType } from "./typing.js";

const addressName = "at";

function address(link: mut<Link>): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    return member(link.tree, self, addressName);
}

function branch(link: mut<Link>, statements: mut<IdList<Statement>>, call: ExpressionId, ends: boolean, tag: uint32 | null): void {
    const action = link.tree.addStatement(ends ? new Evaluate(call, true) : new Return(call));
    if (tag === null) {
        statements.append(action);
        return;
    }
    let inside = new IdList<Statement>();
    inside.append(action);
    if (ends) inside.append(link.tree.addStatement(new Return(null)));
    const from = address(link);
    const head = runtimeCall(link, runtimeHeadat, from);
    const number = member(link.tree, head, "number");
    const wanted = integer(link.tree, tag);
    const test = binary(link.tree, operatorEqual, number, wanted);
    const taken = link.tree.block(inside);
    statements.append(link.tree.addStatement(new If(test, taken, null)));
}

// A function with a branch for each generator: def next(deinit self, mut loop: Loop) raises Failure -> Optional[Address]
function branching(link: mut<Link>, type: TypeId, name: string, result: Id<Type> | null): Method {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const rows = link.names.frames.of(type);
    let statements = new IdList<Statement>();
    // Every sequence of matches can be the one of `findAll`, whose frame has the number 0.
    const item = link.program.types.argument(type, 0);
    const matching = link.program.types.kind(item).same(kindMatch);
    const native = link.names.frames.nativeSource(type);
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const index = rowAt(rows, position);
        const row: FrameName = link.names.frames.row(index);
        const form = frameTypeAt(link, index);
        let at = address(link);
        if (row.inputs !== null) {
            const pending = inputsType(link, index);
            at = applied2(link, runtimeRequestframe, pending, at, loop);
        }
        let call = at;
        if (link.layout.looped(row.body)) call = applied2(link, result === null ? runtimeEndsequencelooped : runtimeNextitemlooped, form, at, loop);
        else call = applied(link, result === null ? runtimeEndsequence : runtimeNextitem, form, at);
        const last = position + 1 === rowCount(rows) && !matching && !native;
        branch(link, statements, call, result === null, last ? null : index + 1);
    }
    if (matching) {
        const form = link.runtimeType(runtimeMatches);
        const at = address(link);
        const call = applied(link, result === null ? runtimeEndsequence : runtimeNextitem, form, at);
        branch(link, statements, call, result === null, native ? 0 : null);
    }
    if (native) {
        const form = valueType(link, item);
        const at = address(link);
        const call = applied(link, result === null ? runtimeEndnative : runtimeNextnative, form, at);
        branch(link, statements, call, result === null, null);
    } else if (!matching && rowCount(rows) === 0) {
        // No generator of the program gives this type.
        const unreached = link.runtime(runtimeUnreached);
        const callee = reference(link.tree, unreached);
        const call = invoke0(link.tree, callee);
        statements.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    const error = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    const direct = result !== null && rowCount(rows) === 1 && !matching && !native;
    return new Method(name, conventionEnd, null, new Routine(parameters, new Outcome(result, error), link.tree.block(statements), direct, null));
}

// Hand the frame to a waiting caller, consuming the sequence handle.
function leave(link: mut<Link>, type: Id<Type>): Method {
    const at = address(link);
    let rows = new IdList<Statement>();
    rows.append(link.tree.addStatement(new Return(at)));
    const inputs = new IdList<Parameter>();
    const parameters = link.tree.parameters.run(inputs);
    const result = new Outcome(type, null);
    return new Method("leave", conventionEnd, null, new Routine(parameters, result, link.tree.block(rows), true, null));
}

// Enter run only on a program producer still holding its inputs. The
// same next and release handle every other state, including native sources.
function consume(link: mut<Link>, type: TypeId, item: Id<Type>): Method {
    let parameters = new IdList<Parameter>();
    const consumer = new Consumer(link, parameters, item);
    let body = new IdList<Statement>();
    let fresh = new IdList<Statement>();
    const rows = link.names.frames.of(type);
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const index = rowAt(rows, i);
        const binding = link.runAt(index);
        const callee = reference(link.tree, binding);
        const args = consumer.arguments(address(link));
        const call = invoke(link.tree, callee, args);
        branch(link, fresh, call, true, index + 1);
    }
    if (fresh.count() !== 0) {
        const at = address(link);
        const head = runtimeCall(link, runtimeHeadat, at);
        const state = member(link.tree, head, "state");
        const zero = integer(link.tree, 0);
        const unopened = binary(link.tree, operatorEqual, state, zero);
        const cases = link.tree.block(fresh);
        body.append(link.tree.addStatement(new If(unopened, cases, null)));
    }
    const self = link.tree.expressions.add(receiver);
    const args = consumer.arguments(take(link.tree, self));
    const call = runtimeCalls(link, runtimeRequests, args);
    body.append(link.tree.addStatement(new Evaluate(call, true)));
    const block = link.tree.block(body);
    const routine = consumer.routine(link, parameters, block);
    return new Method("consume", conventionEnd, null, routine);
}

// The struct of a sequence holds only the address of its frame.
export function writeSequence(link: mut<Link>, type: TypeId): void {
    const binding = link.struct(type);
    const at = link.runtimeType(runtimeAddress);
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField(addressName, at)));
    let methods = new IdList<Method>();
    const handoff = leave(link, at);
    methods.append(link.tree.methods.add(handoff));
    const again = typeOf1(link, intrinsicOptional, at);
    const next = branching(link, type, "next", again);
    methods.append(link.tree.methods.add(next));
    const release = branching(link, type, "release", null);
    methods.append(link.tree.methods.add(release));
    let form = structForm(link, type, copyNever);
    if (link.names.frames.rounds.indirect(type)) {
        const element = link.program.types.argument(type, 0);
        const item = valueType(link, element);
        const method = consume(link, type, item);
        methods.append(link.tree.methods.add(method));
        const bound = new ElementTrait(link.runtime(runtimeWalking), item, "T");
        form = new StructForm(false, false, copyNever, form.end, bound);
    }
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions, null));
}
