// Lowering §28. A borrowed range of checked text and an owned decode of foreign bytes.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import type { mut } from "@platform/core";
import { runtimeFailure, runtimeOwnplace, runtimePosition, runtimeWrongorder } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { ByteRange, type Expression } from "../../tree/expression.js";
import { intrinsicAny, intrinsicInt, intrinsicOptional, intrinsicSpan, intrinsicStaticString, intrinsicString, intrinsicStringSpan, intrinsicUInt8, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorLess } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Handler, If, Protect, Raise, Return, type Statement } from "../../tree/statement.js";
import { conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import { binary, type ExpressionId, invoke, invoke1, invoke2, invoke3, member, method0, method1, named, reference, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { input } from "../slots/operand.js";
import { typeOf1, typeOf2 } from "../types/typing.js";

function argument(link: mut<Link>, parameters: mut<IdList<Parameter>>, type: Id<Type>, name: string): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    parameters.append(link.tree.parameters.add(new Parameter(conventionRead, binding, type)));
    return reference(link.tree, binding);
}

function decoder(link: mut<Link>): Id<Binding> {
    const byte = link.plain(intrinsicUInt8);
    const origin = link.plain(intrinsicAny);
    const bytes = typeOf2(link, intrinsicSpan, byte, origin);
    const string = link.plain(intrinsicString);
    const optional = typeOf1(link, intrinsicOptional, string);
    let parameters = new IdList<Parameter>();
    const data = argument(link, parameters, bytes, "data");
    const inputBytes = named(link.tree, "from_utf8", data);
    const cast = typeValue(link.tree, string);
    const result = invoke1(link.tree, cast, inputBytes);
    let valid = new IdList<Statement>();
    valid.append(link.tree.addStatement(new Return(result)));
    const none = link.tree.expressions.add(absent);
    let invalid = new IdList<Statement>();
    invalid.append(link.tree.addStatement(new Return(none)));
    const attempt = link.tree.block(valid);
    const caught = link.tree.block(invalid);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Protect(attempt, new Handler(null, caught), null)));
    const form = link.tree.parameters.run(parameters);
    const body = link.tree.block(statements);
    const binding = link.tree.bindings.add(new Binding("decodeBytes"));
    link.item(new FunctionItem(binding, new Routine(form, new Outcome(optional, null), body, true, null)));
    return binding;
}

export function decode(link: mut<Link>, data: ExpressionId): ExpressionId {
    let binding = link.decodeBytes;
    if (binding === null) {
        binding = decoder(link);
        link.decodeBytes = binding;
    }
    const call = reference(link.tree, binding);
    return invoke1(link.tree, call, data);
}

function check(link: mut<Link>, statements: mut<IdList<Statement>>, text: ExpressionId, position: ExpressionId, place: ExpressionId): void {
    const name = link.runtime(runtimeOwnplace);
    const callee = reference(link.tree, name);
    const call = invoke3(link.tree, callee, text, position, place);
    statements.append(link.tree.addStatement(new Evaluate(call, true)));
}

function order(link: mut<Link>, statements: mut<IdList<Statement>>, start: ExpressionId, end: ExpressionId, place: ExpressionId): void {
    const reversed = binary(link.tree, operatorLess, end, start);
    const name = link.runtime(runtimeWrongorder);
    const callee = reference(link.tree, name);
    const error = invoke1(link.tree, callee, place);
    let failed = new IdList<Statement>();
    failed.append(link.tree.addStatement(new Raise(error)));
    const body = link.tree.block(failed);
    statements.append(link.tree.addStatement(new If(reversed, body, null)));
}

function slicer(link: mut<Link>, suffix: boolean): Id<Binding> {
    const string = link.plain(intrinsicString);
    const position = link.runtimeType(runtimePosition);
    const location = link.plain(intrinsicStaticString);
    const failure = link.runtimeType(runtimeFailure);
    let parameters = new IdList<Parameter>();
    const text = argument(link, parameters, string, "text");
    const first = argument(link, parameters, position, "first");
    const last = suffix ? null : argument(link, parameters, position, "last");
    const place = argument(link, parameters, location, "place");
    let statements = new IdList<Statement>();
    check(link, statements, text, first, place);
    const start = member(link.tree, first, "at");
    let end: ExpressionId;
    if (last === null) end = method0(link.tree, text, "byte_length");
    else {
        check(link, statements, text, last, place);
        end = member(link.tree, last, "at");
        order(link, statements, start, end, place);
    }
    const range = link.tree.expressions.add(new ByteRange(text, start, end));
    const cast = typeValue(link.tree, string);
    const result = invoke1(link.tree, cast, range);
    statements.append(link.tree.addStatement(new Return(result)));
    const form = link.tree.parameters.run(parameters);
    const body = link.tree.block(statements);
    const name = link.tree.bindings.add(new Binding(suffix ? "textSuffix" : "textRange"));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(string, failure), body, true, null)));
    return name;
}

export function range(frame: mut<Frame>, source: Source, operation: Call, id: OperationId): ExpressionId {
    const suffix = operation.inputs.count === 2;
    let binding = suffix ? frame.link.textSuffix : frame.link.textRange;
    if (binding === null) {
        binding = slicer(frame.link, suffix);
        if (suffix) frame.link.textSuffix = binding;
        else frame.link.textRange = binding;
    }
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    inputs.append(input(frame, source, operation, 0));
    inputs.append(input(frame, source, operation, 1));
    if (!suffix) inputs.append(input(frame, source, operation, 2));
    inputs.append(frame.link.place(source.code.body.row(id).origin));
    return invoke(frame.link.tree, callee, inputs);
}

// LLD 2. A Position already has its byte index. Validate its text before
// reading the index, even if the result is discarded.
function indexOfByte(link: mut<Link>): Id<Binding> {
    const string = link.plain(intrinsicString);
    const position = link.runtimeType(runtimePosition);
    const location = link.plain(intrinsicStaticString);
    const number = link.plain(intrinsicUInt32);
    let parameters = new IdList<Parameter>();
    const text = argument(link, parameters, string, "text");
    const at = argument(link, parameters, position, "position");
    const place = argument(link, parameters, location, "place");
    let statements = new IdList<Statement>();
    check(link, statements, text, at, place);
    const index = member(link.tree, at, "at");
    const cast = typeValue(link.tree, number);
    const result = invoke1(link.tree, cast, index);
    statements.append(link.tree.addStatement(new Return(result)));
    const form = link.tree.parameters.run(parameters);
    const body = link.tree.block(statements);
    const name = link.tree.bindings.add(new Binding("byteIndex"));
    const failure = link.runtimeType(runtimeFailure);
    link.item(new FunctionItem(name, new Routine(form, new Outcome(number, failure), body, true, null)));
    return name;
}

function atByte(link: mut<Link>): Id<Binding> {
    const string = link.plain(intrinsicString);
    const number = link.plain(intrinsicUInt32);
    const position = link.runtimeType(runtimePosition);
    const optional = typeOf1(link, intrinsicOptional, position);
    let parameters = new IdList<Parameter>();
    const text = argument(link, parameters, string, "text");
    const offset = argument(link, parameters, number, "offset");
    const integer = link.plain(intrinsicInt);
    const cast = typeValue(link.tree, integer);
    const index = invoke1(link.tree, cast, offset);
    const span = link.plain(intrinsicStringSpan);
    const view = typeValue(link.tree, span);
    const bytes = invoke1(link.tree, view, text);
    const valid = method1(link.tree, bytes, "is_codepoint_boundary", index);
    const maker = typeValue(link.tree, position);
    const result = invoke2(link.tree, maker, text, index);
    let found = new IdList<Statement>();
    found.append(link.tree.addStatement(new Return(result)));
    const success = link.tree.block(found);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new If(valid, success, null)));
    const none = link.tree.expressions.add(absent);
    statements.append(link.tree.addStatement(new Return(none)));
    const form = link.tree.parameters.run(parameters);
    const body = link.tree.block(statements);
    const name = link.tree.bindings.add(new Binding("bytePlace"));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(optional, null), body, true, null)));
    return name;
}

export function bytePosition(frame: mut<Frame>, source: Source, operation: Call, id: OperationId, offset: boolean): ExpressionId {
    let binding = offset ? frame.link.byteIndex : frame.link.bytePlace;
    if (binding === null) {
        binding = offset ? indexOfByte(frame.link) : atByte(frame.link);
        if (offset) frame.link.byteIndex = binding;
        else frame.link.bytePlace = binding;
    }
    const callee = reference(frame.link.tree, binding);
    const text = input(frame, source, operation, 0);
    const other = input(frame, source, operation, 1);
    if (!offset) return invoke2(frame.link.tree, callee, text, other);
    const place = frame.link.place(source.code.body.row(id).origin);
    return invoke3(frame.link.tree, callee, text, other, place);
}
