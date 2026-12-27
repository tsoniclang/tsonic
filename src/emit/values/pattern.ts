// The calls for `RegExp` and `Match`: LLD 04 section 13.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Error, type mut } from "@platform/core";
import { builtDivide, builtGroup, builtGroupEnd, builtGroupStart, type BuiltIn, builtMatch, builtMatchEnd, builtMatches, builtMatchStart,
    builtMatchText, builtNamed, builtNamedEnd, builtNamedStart, builtRegExp, builtRewrite, builtRewriteAll, builtSwap, builtSwapAll,
    builtTest } from "@types/builtins/operations";
import { runtimeCreatepattern, runtimeDividetext, runtimeFindall, runtimeGroupend, runtimeGroupstart, runtimeGrouptext, runtimeMatchend, runtimeMatchstart,
    runtimeMatchtext, type RuntimeName, runtimeNamedend, runtimeNamedstart, runtimeNamedtext, runtimeRewriting, runtimeSearchfrom,
    runtimeSearchpattern, runtimeSwapevery, runtimeSwapfirst, runtimeTestpattern } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { Evaluate, type Statement, Variable, While } from "../../tree/statement.js";
import { runtimeCalls } from "../adapters/apply.js";
import { giveLoop } from "../operations/closure.js";
import { type ExpressionId, invoke, invoke1, member, method0, method1, reference, take, truth, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { input, inputType, plainCall, taken } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { valueType } from "../types/typing.js";

// The text of the function for the match that was found.
function answered(frame: mut<Frame>, source: Source, operation: Call, rewriting: Id<Binding>): ExpressionId {
    const row = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, 2));
    const callee = taken(frame, source, row);
    let inputs = new IdList<Expression>();
    giveLoop(frame, inputs, source.layout.valueLooped(inputType(source, operation, 2)));
    const state = reference(frame.link.tree, rewriting);
    const found = member(frame.link.tree, state, "found");
    const match = method0(frame.link.tree, found, "value");
    inputs.append(match);
    const method = member(frame.link.tree, callee, "call");
    return invoke(frame.link.tree, method, inputs);
}

// The replacement with a function: a loop that calls it for each match.
function rewrite(frame: mut<Frame>, source: Source, operation: Call, every: boolean): ExpressionId {
    let inputs = new IdList<Expression>();
    const words = input(frame, source, operation, 0);
    inputs.append(words);
    const pattern = input(frame, source, operation, 1);
    inputs.append(pattern);
    inputs.append(truth(frame.link.tree, every));
    const made = runtimeCalls(frame.link, runtimeRewriting, inputs);
    const rewriting = frame.link.tree.bindings.add(new Binding("rewriting"));
    const type = frame.link.runtimeType(runtimeRewriting);
    frame.statement(new Variable(rewriting, type, made));
    const by = answered(frame, source, operation, rewriting);
    const state = reference(frame.link.tree, rewriting);
    const put = method1(frame.link.tree, state, "put", by);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Evaluate(put, false)));
    const again = reference(frame.link.tree, rewriting);
    const next = method0(frame.link.tree, again, "next");
    const block = frame.link.tree.block(body);
    frame.statement(new While(next, block));
    const done = reference(frame.link.tree, rewriting);
    const last = take(frame.link.tree, done);
    return method0(frame.link.tree, last, "finish");
}

// The frame of the matches, which the sequence owns.
function matches(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    const result = operation.result;
    const at = plainCall(frame, source, id, operation, runtimeFindall);
    if (result === null) throw new Error("Matches without a result");
    const type = valueType(frame.link, source.slot(result).type);
    const form = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, form, at);
}

// The operations that are one call of the runtime with the same inputs.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtTest)) return runtimeTestpattern;
    if (operation.same(builtSwap)) return runtimeSwapfirst;
    if (operation.same(builtSwapAll)) return runtimeSwapevery;
    if (operation.same(builtDivide)) return runtimeDividetext;
    if (operation.same(builtMatchText)) return runtimeMatchtext;
    if (operation.same(builtMatchStart)) return runtimeMatchstart;
    if (operation.same(builtMatchEnd)) return runtimeMatchend;
    if (operation.same(builtGroup)) return runtimeGrouptext;
    if (operation.same(builtGroupStart)) return runtimeGroupstart;
    if (operation.same(builtGroupEnd)) return runtimeGroupend;
    if (operation.same(builtNamed)) return runtimeNamedtext;
    if (operation.same(builtNamedStart)) return runtimeNamedstart;
    return operation.same(builtNamedEnd) ? runtimeNamedend : null;
}

// An operation of a pattern or a match.
export function patternCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name);
    if (built.same(builtMatch)) return plainCall(frame, source, id, operation, operation.inputs.count === 3 ? runtimeSearchfrom : runtimeSearchpattern);
    if (built.same(builtMatches)) return matches(frame, source, id, operation);
    if (built.same(builtRewrite) || built.same(builtRewriteAll)) return rewrite(frame, source, operation, built.same(builtRewriteAll));
    if (built.same(builtRegExp)) return plainCall(frame, source, id, operation, runtimeCreatepattern);
    throw new Error("An operation that does not belong here");
}
