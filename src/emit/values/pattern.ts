import { IdList } from "@base/identity/list";
import type { BuiltInTarget } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { type BuiltIn, builtDivide, builtGroup, builtGroupEnd, builtGroupStart, builtMatch, builtMatchEnd,
    builtMatches, builtMatchStart, builtMatchText, builtNamed, builtNamedEnd, builtNamedStart,
    builtRegExp, builtRewrite, builtRewriteAll, builtSwap, builtSwapAll, builtTest } from "@types/builtins/operations";
import { Error, type mut } from "@platform/core";
import { type RuntimeFunction, runtimeCreatePattern, runtimeDivide, runtimeGroupEnd, runtimeGroupStart, runtimeGroupText, runtimeMatchEnd,
    runtimeMatches, runtimeMatchStart, runtimeNamedEnd, runtimeNamedStart, runtimeNamedText,
    runtimeRewrite, runtimeRewriteAll, runtimeSearch, runtimeSwap, runtimeSwapAll } from "../../runtime/catalog.js";
import { Element, type Expression } from "../../tree/expression.js";
import { assign } from "../slots/result.js";
import { type ExpressionId, integer, invokeMember, member, nothing } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { faultSite, type Source } from "../frame/source.js";
import { placeIn } from "./text.js";

// The runtime function that takes the same inputs and cannot fail, or null.
function sameFunction(operation: BuiltIn): RuntimeFunction | null {
    if (operation.same(builtMatches)) return runtimeMatches;
    if (operation.same(builtSwap)) return runtimeSwap;
    if (operation.same(builtSwapAll)) return runtimeSwapAll;
    if (operation.same(builtRewrite)) return runtimeRewrite;
    if (operation.same(builtRewriteAll)) return runtimeRewriteAll;
    if (operation.same(builtDivide)) return runtimeDivide;
    if (operation.same(builtMatchStart)) return runtimeMatchStart;
    if (operation.same(builtMatchEnd)) return runtimeMatchEnd;
    return null;
}

// The runtime function that fails if the pattern has no such group, or null.
function groupFunction(operation: BuiltIn): RuntimeFunction | null {
    if (operation.same(builtGroup)) return runtimeGroupText;
    if (operation.same(builtGroupStart)) return runtimeGroupStart;
    if (operation.same(builtGroupEnd)) return runtimeGroupEnd;
    if (operation.same(builtNamed)) return runtimeNamedText;
    if (operation.same(builtNamedStart)) return runtimeNamedStart;
    if (operation.same(builtNamedEnd)) return runtimeNamedEnd;
    return null;
}

// search(pattern, text, from)
function match(frame: mut<Frame>, source: Source, id: OperationId, inputs: IdList<Expression>): ExpressionId {
    const from = inputs.count() === 3 ? placeIn(frame, inputs.at(1), inputs.at(2), faultSite(source, id, "Find")) : integer(frame.link.tree, 0);
    let all = new IdList<Expression>();
    all.append(inputs.at(0));
    all.append(inputs.at(1));
    all.append(from);
    return frame.link.invoke(runtimeSearch, all);
}

// The call of an operation of a pattern or of a match.
export function patternCall(frame: mut<Frame>, source: Source, id: OperationId, target: BuiltInTarget, inputs: mut<IdList<Expression>>): ExpressionId {
    const operation: BuiltIn = target.operation;
    if (operation.same(builtTest)) {
        const pattern = frame.keep(inputs.at(0), null);
        const value = frame.keep(inputs.at(1), null);
        const index = member(frame.link.tree, pattern, "lastIndex");
        const zero = integer(frame.link.tree, 0);
        assign(frame, index, zero);
        let text = new IdList<Expression>();
        text.append(value);
        return invokeMember(frame.link.tree, pattern, "test", text);
    }
    const same = sameFunction(operation);
    if (same !== null) return frame.link.invoke(same, inputs);
    if (operation.same(builtMatch)) return match(frame, source, id, inputs);
    if (operation.same(builtMatchText)) {
        const whole = integer(frame.link.tree, 0);
        return frame.link.tree.expressions.add(new Element(inputs.at(0), whole));
    }
    if (operation.same(builtRegExp)) {
        if (inputs.count() === 1) inputs.append(nothing(frame.link.tree));
        return frame.link.invoke(runtimeCreatePattern, inputs);
    }
    const group = groupFunction(operation);
    if (group === null) throw new Error("Expected a pattern group operation");
    frame.locate(inputs, faultSite(source, id, "Group"));
    return frame.link.invoke(group, inputs);
}
