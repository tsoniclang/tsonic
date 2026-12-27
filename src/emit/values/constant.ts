import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { AbsentConstant, AggregateConstant, CallableConstant, type Constant, type ConstantId, FilledConstant, PatternConstant, ScalarConstant,
    TextConstant } from "@core/storage/constant";
import type { Run } from "@core/storage/run";
import { domainBFloat16, domainFloat16, domainFloat32, NumericDomain } from "@names/declarations/standard";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { floating, kindArray, kindBoolean, kindList, kindString, kindUnion } from "@types/domains/domains";
import { signedInteger } from "@types/domains/numbers";
import type { TypeId } from "@types/rows/type-rows";
import type { Scalar } from "@types/domains/value";
import { fieldAt } from "../../layout/class.js";
import { homeKept, homeStatic } from "../../layout/constant.js";
import { loanForm } from "../../layout/loan.js";
import { concat } from "../../platform/format.js";
import { runtimeBfloatBits, runtimeHalfBits, runtimeChanged, runtimeInfinity32, runtimeInfinity64, runtimeLiteralpattern, runtimeNan32,
    runtimeNan64 } from "../../runtime/catalog.js";
import type { Binding } from "../../tree/binding.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { ConstantItem, FunctionItem } from "../../tree/item.js";
import { absent, FloatLiteral, IntegerLiteral } from "../../tree/literal.js";
import { operatorNegate } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import { type Parameter, Outcome, TextName, type Type } from "../../tree/type.js";
import { newObject, requireLoanType, runtimeCall, runtimeCalls, whichConstructor } from "../adapters/apply.js";
import { widenValue } from "./arm.js";
import { plainFunction } from "../types/dispatch.js";
import { type ExpressionId, integer, invoke0, list, load, method0, method2, named, reference, text, truth, typeValue, unary } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { valueType } from "../types/typing.js";

const singleInfinity: uint32 = 0x7f80_0000;
const doubleInfinity: uint32 = 0x7ff0_0000;
const signBit: uint32 = 0x8000_0000;

// NaN and the infinities have no literal.
function special(link: mut<Link>, single: boolean, high: uint32, low: uint32): ExpressionId | null {
    const word = single ? low : high;
    const size = word & 0x7fff_ffff;
    const infinity = single ? singleInfinity : doubleInfinity;
    if (size < infinity) return null;
    const endless = size === infinity && (single || low === 0);
    let name = single ? runtimeNan32 : runtimeNan64;
    if (endless) name = single ? runtimeInfinity32 : runtimeInfinity64;
    const binding = link.runtime(name);
    const value = reference(link.tree, binding);
    return endless && word >= signBit ? unary(link.tree, operatorNegate, value) : value;
}

function number(link: mut<Link>, domain: NumericDomain, high: uint32, low: uint32): ExpressionId {
    if (!floating(domain)) return link.tree.expressions.add(new IntegerLiteral(high, low, signedInteger(domain)));
    if (domain.same(domainFloat16) || domain.same(domainBFloat16)) {
        const bits = integer(link.tree, low);
        return runtimeCall(link, domain.same(domainFloat16) ? runtimeHalfBits : runtimeBfloatBits, bits);
    }
    const single = domain.same(domainFloat32);
    const other = special(link, single, high, low);
    return other === null ? link.tree.expressions.add(new FloatLiteral(high, low, single)) : other;
}

function scalar(link: mut<Link>, value: Scalar): ExpressionId {
    const subject = value.kind.domain();
    if (subject !== null) return number(link, subject, value.bits.high, value.bits.low);
    if (value.kind.same(kindBoolean)) return truth(link.tree, value.bits.low !== 0);
    throw new Error("Expected a number or a truth value");
}

// literalpattern["a+", "i"](), whose table is computed while the program is built.
function literalPattern(link: mut<Link>, pattern: PatternConstant): ExpressionId {
    const value = pattern.value;
    const flags = concat(value.flags.ignoresCase ? "i" : "", concat(value.flags.everyLine ? "m" : "", value.flags.dotAll ? "s" : ""));
    let types = new IdList<Type>();
    const first = link.plain(new TextName(value.text));
    types.append(first);
    const second = link.plain(new TextName(flags));
    types.append(second);
    const run = link.tree.types.run(types);
    const callee = link.runtime(runtimeLiteralpattern);
    const special = link.tree.expressions.add(new Specialize(callee, run));
    return invoke0(link.tree, special);
}

// A static operand has one spelling in the module. Taking its value still gives the reader its own copy.
export function constantOperand(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    const row = program.rows.constants.at(id);
    const type = is<AggregateConstant>(row) ? row.type : is<FilledConstant>(row) ? row.type : null;
    if (type === null || !link.layout.bits.has(type)) return constantValue(link, program, id);
    const value = shared(link, program, id, type);
    return method0(link.tree, value, "copy");
}

// The initializer itself, including the components of an aggregate.
export function constantValue(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    const constant = program.rows.constants.at(id);
    if (is<ScalarConstant>(constant)) return scalar(link, constant.value);
    if (is<TextConstant>(constant)) return text(link.tree, constant.value);
    if (is<AbsentConstant>(constant)) return link.tree.expressions.add(absent);
    if (is<AggregateConstant>(constant)) return aggregate(link, program, constant);
    if (is<FilledConstant>(constant)) return filled(link, program, constant);
    if (is<CallableConstant>(constant)) {
        if (link.gpu.device !== null) return truth(link.tree, false);
        const number = link.names.callables.constant(id);
        return plainFunction(link, constant.type, number);
    }
    if (is<PatternConstant>(constant)) return literalPattern(link, constant);
    throw new Error("A body of an instance has a constant of a template");
}

// `loop.keep(3, names)[]`, where the function `names` makes the constant. The backend gives each such constant a number.
export function kept(frame: mut<Frame>, maker: Id<Binding>, id: ConstantId): ExpressionId {
    const loop = frame.loop;
    if (loop === null) throw new Error("A function without the loop reads a constant that the loop keeps");
    const number = integer(frame.link.tree, frame.link.layout.bits.position(id));
    const make = reference(frame.link.tree, maker);
    const pointer = method2(frame.link.tree, loop, "keep", number, make);
    // Loop.keep gives a mutable pointer. A stored read loan must reborrow its referent.
    return load(frame.link.tree, pointer, true);
}

// The function that makes a constant which the loop keeps. It has the name of the constant.
export function writeMaker(link: mut<Link>, binding: Id<Binding>, type: TypeId, value: ExpressionId): void {
    const result = valueType(link, type);
    const last = link.tree.addStatement(new Return(value));
    let statements = new IdList<Statement>();
    statements.append(last);
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(result, null), body, false, null)));
}

// A text literal and a module text both have to become a String before the program takes an address.
export function textPlace(frame: mut<Frame>, id: ConstantId, type: TypeId, value: ExpressionId): ExpressionId {
    if (!frame.link.program.types.kind(type).same(kindString)) throw new Error("A text loan requires a String");
    const form = valueType(frame.link, type);
    return frame.textPlace(id, form, value);
}

// A constant as a place. The caller takes its address only for a loan that is stored as a pointer.
export function constantLoan(frame: mut<Frame>, program: Program, id: ConstantId, type: TypeId): ExpressionId {
    if (loanForm(program, type, false).whole) return constantOperand(frame.link, program, id);
    const row = program.rows.constants.at(id);
    if (is<AggregateConstant>(row)) requireLoanType(frame.link, row.type, type);
    else if (is<FilledConstant>(row)) requireLoanType(frame.link, row.type, type);
    else if (is<PatternConstant>(row)) requireLoanType(frame.link, row.type, type);
    const home = frame.link.layout.bits.home(program, id);
    if (home.same(homeKept)) {
        const known = frame.link.knownValue(id);
        const maker = known === null ? frame.link.value(id) : known;
        if (known === null) {
            const made = constantValue(frame.link, program, id);
            writeMaker(frame.link, maker, type, made);
        }
        return kept(frame, maker, id);
    }
    if (home.same(homeStatic)) return shared(frame.link, program, id, type);
    const value = constantValue(frame.link, program, id);
    return textPlace(frame, id, type, value);
}

// global_constant[name](), the place of a constant of numbers.
export function inMemory(link: mut<Link>, name: Id<Binding>): ExpressionId {
    const callee = link.library("std.builtin.globals", "global_constant");
    const value = link.plain(name);
    let types = new IdList<Type>();
    types.append(value);
    const run = link.tree.types.run(types);
    const special = link.tree.expressions.add(new Specialize(callee, run));
    return invoke0(link.tree, special);
}

// An unnamed static constant gets a name in the module that reads it.
function shared(link: mut<Link>, program: Program, id: ConstantId, type: TypeId): ExpressionId {
    const known = link.knownValue(id);
    if (known !== null) return inMemory(link, known);
    const name = link.value(id);
    const form = valueType(link, type);
    const value = constantValue(link, program, id);
    link.item(new ConstantItem(name, form, value));
    return inMemory(link, name);
}

function inputs(link: mut<Link>, program: Program, components: Run<Constant>): IdList<Expression> {
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < components.count; position += 1) {
        const part = program.rows.pool.at(components, position);
        const value = constantValue(link, program, part);
        parts.append(value);
    }
    return move(parts);
}

function aggregate(link: mut<Link>, program: Program, constant: AggregateConstant): ExpressionId {
    const kind = program.types.kind(constant.type);
    if (kind.same(kindUnion)) {
        const part = program.rows.pool.at(constant.components, 0);
        const value = constantValue(link, program, part);
        const arm = armOf(program, constant);
        return widenValue(link, arm, constant.type, value);
    }
    if (kind.same(kindArray) || kind.same(kindList)) {
        const items = inputs(link, program, constant.components);
        return list(link.tree, items);
    }
    let fields = new IdList<Expression>();
    const whole = link.names.constructors.whole(constant.type);
    if (whole !== null) fields.append(whichConstructor(link, whole));
    for (let position: uint32 = 0; position < constant.components.count; position += 1) {
        const field = fieldAt(program, constant.type, position);
        const part = program.rows.pool.at(constant.components, position);
        if (!field.content.owned()) throw new Error("Expected a constant without a loan");
        const value = constantValue(link, program, part);
        fields.append(whole === null ? named(link.tree, field.name, value) : value);
    }
    return newObject(link, constant.type, move(fields));
}

// The arm of a union that a constant holds. A text is the only constant that does not name its type.
function armOf(program: Program, union: AggregateConstant): TypeId {
    const value = program.rows.constants.at(program.rows.pool.at(union.components, 0));
    if (is<ScalarConstant>(value)) return value.type;
    if (is<AbsentConstant>(value)) return value.type;
    if (is<PatternConstant>(value)) return value.type;
    if (is<AggregateConstant>(value)) return value.type;
    if (is<FilledConstant>(value)) return value.type;
    if (!is<TextConstant>(value)) throw new Error("A body of an instance has a constant of a template");
    for (let position: uint32 = 0; position < program.types.memberCount(union.type); position += 1) {
        const arm = program.types.member(union.type, position);
        if (program.types.kind(arm).same(kindString)) return arm;
    }
    throw new Error("The union has no text");
}

// changed(Array[Int32, 5](), [1, 3], [7, 8])
function filled(link: mut<Link>, program: Program, constant: FilledConstant): ExpressionId {
    const type = valueType(link, constant.type);
    const callee = typeValue(link.tree, type);
    const zeros = invoke0(link.tree, callee);
    if (constant.changes.count === 0) return zeros;
    let positions = new IdList<Expression>();
    let values = new IdList<Expression>();
    for (let index: uint32 = 0; index < constant.changes.count; index += 1) {
        const change = program.rows.changes.at(program.rows.pool.at(constant.changes, index));
        positions.append(integer(link.tree, change.position));
        const value = constantValue(link, program, change.value);
        values.append(value);
    }
    const at = list(link.tree, positions);
    const written = list(link.tree, values);
    let parts = new IdList<Expression>();
    parts.append(zeros);
    parts.append(at);
    parts.append(written);
    return runtimeCalls(link, runtimeChanged, parts);
}
