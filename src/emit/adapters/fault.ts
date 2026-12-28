import type { FailurePlan } from "@program/targets/selection/failure";
// Lowering §24.2. The selected report is the error type of the whole program.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import { type mut } from "@platform/core";
import { faultBounds, faultConversionRange, faultForeign, faultGroup, faultKey, faultOrder, faultOverflow,
    faultReentry, faultSeparator, faultShiftRange, faultZeroDivisor } from "@types/domains/operators";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { receiver, Specialize } from "../../tree/expression.js";
import { intrinsicAnyType, intrinsicPrint, intrinsicMovable, intrinsicDeinitable, intrinsicConforms, intrinsicWritable, intrinsicNever, intrinsicStaticString, intrinsicString } from "../../tree/intrinsic.js";
import { AliasItem, FunctionItem, Method } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { conventionMake, conventionOwn, conventionRead, Outcome, Parameter, TraitPair, type Type } from "../../tree/type.js";
import { type ExpressionId, invoke1, invoke2, invoke3, member, method0, named, reference, take, text, typeValue, integer } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { writeHost } from "./host.js";
import { damaged } from "./runtime.js";

function input(link: mut<Link>, list: mut<IdList<Parameter>>, name: string, type: Id<Type>, owned: boolean): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    const mode = owned ? conventionOwn : conventionRead;
    list.append(link.tree.parameters.add(new Parameter(mode, binding, type)));
    return reference(link.tree, binding);
}

function routine(link: mut<Link>, inputs: IdList<Parameter>, statements: IdList<Statement>, result: Id<Type> | null): Routine {
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    return new Routine(parameters, new Outcome(result, null), body, false, null);
}

function write(link: mut<Link>, name: string, code: Routine): void {
    const binding = link.tree.bindings.add(new Binding(name));
    link.item(new FunctionItem(binding, code));
}

function plain(link: mut<Link>, source: InstanceId, message: ExpressionId, place: ExpressionId): ExpressionId {
    const binding = link.instance(source);
    const factory = reference(link.tree, binding);
    const string = link.plain(intrinsicString);
    const cast = typeValue(link.tree, string);
    const location = invoke1(link.tree, cast, place);
    const none = link.tree.expressions.add(absent);
    return invoke3(link.tree, factory, message, location, none);
}

export function reportConstructor(link: mut<Link>, source: InstanceId): Method {
    let inputs = new IdList<Parameter>();
    const string = link.plain(intrinsicString);
    const literal = link.plain(intrinsicStaticString);
    const message = input(link, inputs, "message", string, false);
    const place = input(link, inputs, "place", literal, false);
    const value = plain(link, source, message, place);
    const self = link.tree.expressions.add(receiver);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Assign(self, value)));
    const code = routine(link, inputs, body, null);
    return new Method("__init__", conventionMake, null, code);
}

function check(link: mut<Link>, source: InstanceId, failure: Id<Type>, name: string, reason: string | null): void {
    let inputs = new IdList<Parameter>();
    const string = link.plain(intrinsicString);
    const literal = link.plain(intrinsicStaticString);
    const message = reason === null ? input(link, inputs, "message", string, false) : text(link.tree, reason);
    const place = input(link, inputs, "place", literal, false);
    const value = plain(link, source, message, place);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Return(value)));
    const code = routine(link, inputs, body, failure);
    write(link, name, code);
}

function forward(link: mut<Link>, name: Id<Binding>, failure: Id<Type>): void {
    let inputs = new IdList<Parameter>();
    const error = input(link, inputs, "error", failure, true);
    const literal = link.plain(intrinsicStaticString);
    input(link, inputs, "place", literal, false);
    const value = take(link.tree, error);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Return(value)));
    const code = routine(link, inputs, body, failure);
    link.item(new FunctionItem(name, code));
}

function translated(link: mut<Link>, source: InstanceId, value: ExpressionId, place: ExpressionId): Block {
    const string = link.plain(intrinsicString);
    const cast = typeValue(link.tree, string);
    const message = invoke1(link.tree, cast, value);
    const result = plain(link, source, message, place);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Return(result)));
    return link.tree.block(body);
}

function nativeError(link: mut<Link>, name: Id<Binding>, source: InstanceId, failure: Id<Type>): void {
    const movable = link.plain(intrinsicMovable);
    const deinitable = link.plain(intrinsicDeinitable);
    const bound = link.plain(new TraitPair(movable, deinitable));
    const binding = link.tree.bindings.add(new Binding("T"));
    const type = link.plain(binding);
    let inputs = new IdList<Parameter>();
    const error = input(link, inputs, "error", type, true);
    const literal = link.plain(intrinsicStaticString);
    const place = input(link, inputs, "place", literal, false);
    const conforms = link.plain(intrinsicConforms);
    const callee = typeValue(link.tree, conforms);
    const actual = typeValue(link.tree, type);
    const writable = link.plain(intrinsicWritable);
    const trait = typeValue(link.tree, writable);
    const test = invoke2(link.tree, callee, actual, trait);
    const reflect = link.library("std.reflection", "reflect");
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const reflected = link.tree.expressions.add(new Specialize(reflect, run));
    const title = method0(link.tree, reflected, "name");
    const yes = translated(link, source, error, place);
    const no = translated(link, source, title, place);
    let choice = new If(test, yes, no);
    choice.compileTime = true;
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(choice));
    let code = routine(link, inputs, body, failure);
    code.generic = new Parameter(conventionRead, binding, bound);
    link.item(new FunctionItem(name, code));
}

function halt(link: mut<Link>, name: string, reason: string): void {
    const message = text(link.tree, reason);
    const stop = damaged(link, message);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Evaluate(stop, true)));
    const result = link.plain(intrinsicNever);
    const code = routine(link, new IdList<Parameter>(), body, result);
    write(link, name, code);
}

function impossible(link: mut<Link>, failure: Id<Type>, produces: boolean): void {
    const bound = link.plain(intrinsicAnyType);
    const generic = link.tree.bindings.add(new Binding("T"));
    const type = link.plain(generic);
    let inputs = new IdList<Parameter>();
    let body = new IdList<Statement>();
    if (produces) {
        const message = text(link.tree, "A defect of the compiler: a value of an interface without a class");
        const stop = damaged(link, message);
        body.append(link.tree.addStatement(new Evaluate(stop, true)));
    } else input(link, inputs, "value", type, false);
    const parameters = link.tree.parameters.run(inputs);
    const statements = link.tree.block(body);
    const outcome = new Outcome(produces ? type : null, produces ? failure : null);
    let code = new Routine(parameters, outcome, statements, false, null);
    code.generic = new Parameter(conventionRead, generic, bound);
    write(link, produces ? "noclass" : "handed", code);
}

function line(link: mut<Link>, body: mut<IdList<Statement>>, print: ExpressionId, file: ExpressionId, error: ExpressionId, prefix: string, field: string): void {
    const label = text(link.tree, prefix);
    const value = member(link.tree, error, field);
    const call = invoke3(link.tree, print, label, value, file);
    body.append(link.tree.addStatement(new Evaluate(call, true)));
}

function uncaught(link: mut<Link>, failure: Id<Type>): void {
    let inputs = new IdList<Parameter>();
    const error = input(link, inputs, "failure", failure, false);
    const binding = link.plain(intrinsicPrint);
    const print = typeValue(link.tree, binding);
    const stream = link.library("std.sys", "stderr");
    const value = reference(link.tree, stream);
    const file = named(link.tree, "file", value);
    let body = new IdList<Statement>();
    line(link, body, print, file, error, "Error:", "text");
    line(link, body, print, file, error, "    at", "place");
    const exit = link.library("std.sys", "exit");
    const stop = reference(link.tree, exit);
    const one = integer(link.tree, 1);
    const call = invoke1(link.tree, stop, one);
    body.append(link.tree.addStatement(new Evaluate(call, true)));
    const code = routine(link, inputs, body, null);
    write(link, "report", code);
}

export function writeFault(link: mut<Link>, plan: FailurePlan): void {
    const source = plan.factory;
    const target = link.struct(plan.report);
    const alias = link.tree.bindings.add(new Binding("Failure"));
    link.item(new AliasItem(alias, target));
    const failure = link.plain(alias);
    check(link, source, failure, "makefailure", null);
    check(link, source, failure, "divisor", faultZeroDivisor.text);
    check(link, source, failure, "overflow", faultOverflow.text);
    check(link, source, failure, "shiftrange", faultShiftRange.text);
    check(link, source, failure, "conversion", faultConversionRange.text);
    check(link, source, failure, "bounds", faultBounds.text);
    check(link, source, failure, "missingkey", faultKey.text);
    check(link, source, failure, "foreignplace", faultForeign.text);
    check(link, source, failure, "wrongorder", faultOrder.text);
    check(link, source, failure, "emptyseparator", faultSeparator.text);
    check(link, source, failure, "reentry", faultReentry.text);
    check(link, source, failure, "missinggroup", faultGroup.text);
    const translate = link.tree.bindings.add(new Binding("fromnative"));
    forward(link, translate, failure);
    nativeError(link, translate, source, failure);
    halt(link, "wrongarm", "A defect of the compiler: a union without this arm");
    halt(link, "unreached", "A defect of the compiler: a way that the program cannot take");
    impossible(link, failure, false);
    impossible(link, failure, true);
    uncaught(link, failure);
    const host = link.names.functions.host;
    if (host !== null) writeHost(link, host, plan, failure);
}
