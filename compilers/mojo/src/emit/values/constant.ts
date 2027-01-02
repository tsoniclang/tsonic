import type { ModuleConstantId } from "@core/storage/key";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Reading } from "../frame/source.js";
import { activeType } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "@core/storage/constant";
import type { Run, ProgramPool } from "@core/storage/run";
import {
    domainBFloat16,
    domainFloat16,
    domainFloat32,
    domainInt128,
    domainUInt128,
    NumericDomain,
} from "@names/declarations/standard";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { appendScalar, createText, finishText, type TextPieces } from "@platform/unicode";
import { unitLength } from "@platform/strings";
import type { Program, SourceSite } from "@program/rows/program";
import {
    floating,
    kindArray,
    kindBoolean,
    kindChar,
    kindList,
    kindString,
    kindUnion,
    numeric,
} from "@types/domains/domains";
import { signedInteger, widthOf } from "@types/domains/numbers";
import type { TypeId } from "@types/rows/type-rows";
import type { Scalar } from "@types/domains/value";
import { fieldInput } from "./packed.js";
import { fieldAt } from "../../layout/class.js";
import { numberKind } from "../../layout/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { homeKept, homeStatic, identityModule, identityName } from "../../layout/constant.js";
import { loanForm } from "../../layout/loan.js";
import {
    runtimeBfloatBits,
    runtimeConstantplace,
    runtimeHalfBits,
    runtimeChanged,
    runtimeNumericTable,
    runtimeInfinity32,
    runtimeInfinity64,
    runtimeNan32,
    runtimeNan64,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { ConstantItem, FunctionItem } from "../../tree/item.js";
import { absent, FloatLiteral, IntegerLiteral } from "../../tree/literal.js";
import { intrinsicInt128, intrinsicStaticOrigin, intrinsicUInt128 } from "../../tree/intrinsic.js";
import { operatorBitOr, operatorNegate, operatorShiftLeft } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import { type Parameter, Outcome, ReadReference, TextName, type Type } from "../../tree/type.js";
import { applied, newObject, requireLoanType, runtimeCall, runtimeCalls } from "../adapters/apply.js";
import { widenValue } from "./arm.js";
import { plainFunction } from "../types/receiver.js";
import {
    binary,
    callPlace,
    type ExpressionId,
    integer,
    invoke0,
    invoke1,
    list,
    load,
    method0,
    reference,
    text,
    truth,
    typeValue,
    unary,
} from "../frame/expression.js";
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
    if (size < infinity) {
        return null;
    }
    const endless = size === infinity && (single || low === 0);
    let name = single ? runtimeNan32 : runtimeNan64;
    if (endless) {
        name = single ? runtimeInfinity32 : runtimeInfinity64;
    }
    const binding = link.runtime(name);
    const value = reference(link.tree, binding);
    return endless && word >= signBit ? unary(link.tree, operatorNegate, value) : value;
}

function number(link: mut<Link>, domain: NumericDomain, high: uint32, low: uint32): ExpressionId {
    if (!floating(domain)) {
        const signed = signedInteger(domain);
        const width = widthOf(domain);
        // Stored bits stop at the declared width. The decimal printer consumes signed pairs.
        if (signed && width <= 32 && (low & (signBit >> (32 - width))) !== 0) {
            const all: uint32 = 0xffff_ffff;
            const extended = width === 32 ? low : low | (all << width);
            return link.tree.addExpression(new IntegerLiteral(0xffff_ffff, extended, true));
        }
        return link.tree.addExpression(new IntegerLiteral(high, low, signed));
    }
    if (domain.same(domainFloat16) || domain.same(domainBFloat16)) {
        const bits = integer(link.tree, low);
        return runtimeCall(link, domain.same(domainFloat16) ? runtimeHalfBits : runtimeBfloatBits, bits);
    }
    const single = domain.same(domainFloat32);
    const other = special(link, single, high, low);
    return other === null ? link.tree.addExpression(new FloatLiteral(high, low, single)) : other;
}

function wideInteger(link: mut<Link>, value: Scalar, signed: boolean): ExpressionId {
    const bits = value.bits;
    const type = link.plain(intrinsicUInt128);
    const convert = typeValue(link.tree, type);
    const upper = link.tree.addExpression(new IntegerLiteral(bits.word0, bits.word1, false));
    const lower = link.tree.addExpression(new IntegerLiteral(bits.word2, bits.word3, false));
    const high = invoke1(link.tree, convert, upper);
    const low = invoke1(link.tree, convert, lower);
    const shift = integer(link.tree, 64);
    const top = binary(link.tree, operatorShiftLeft, high, shift);
    const word = binary(link.tree, operatorBitOr, top, low);
    if (!signed) {
        return word;
    }
    const destination = link.plain(intrinsicInt128);
    const cast = typeValue(link.tree, destination);
    return invoke1(link.tree, cast, word);
}

function scalar(link: mut<Link>, value: Scalar): ExpressionId {
    const subject = value.kind.domain();
    if (subject !== null) {
        if (subject.same(domainInt128) || subject.same(domainUInt128)) {
            return wideInteger(link, value, subject.same(domainInt128));
        }
        return number(link, subject, value.bits.word2, value.bits.word3);
    }
    if (value.kind.same(kindChar)) {
        return integer(link.tree, value.bits.word3);
    }
    if (value.kind.same(kindBoolean)) {
        return truth(link.tree, value.bits.word3 !== 0);
    }
    throw new Error("Expected a scalar constant");
}

// A static operand has one spelling in the module. Taking its value still gives the reader its own copy.
export function constantOperand(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    const row = program.value(id);
    const type = is<AggregateConstant>(row) ? row.type : is<FilledConstant>(row) ? row.type : null;
    if (type === null || !link.layout.bits.has(type)) {
        return constantValue(link, program, id);
    }
    const value = shared(link, program, id, type);
    return method0(link.tree, value, "copy");
}

// The initializer itself, including the components of an aggregate.
export function constantValue(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    const constant = program.value(id);
    if (is<ScalarConstant>(constant)) {
        return scalar(link, constant.value);
    }
    if (is<TextConstant>(constant)) {
        return text(link.tree, constant.value);
    }
    if (is<AbsentConstant>(constant)) {
        return link.tree.addExpression(absent);
    }
    if (is<AggregateConstant>(constant)) {
        return aggregate(link, program, constant);
    }
    if (is<FilledConstant>(constant)) {
        return filled(link, program, constant);
    }
    if (is<CallableConstant>(constant)) {
        if (link.inDevice()) {
            return truth(link.tree, false);
        }
        const number = link.names.callables.constant(id);
        return plainFunction(link, constant.type, number);
    }
    throw new Error("A body of an instance has a constant of a template");
}

// Only the declaration spells out the publication key. Clients import the accessor.
export function writeAccessor(link: mut<Link>, binding: Id<Binding>, id: ModuleConstantId, value: ExpressionId): void {
    const row = link.program.constant(id);
    const name = link.names.constant(id);
    const qualified = concat(concat(link.names.modules.path(row.module), "."), name);
    const key =
        row.owner === null
            ? qualified
            : concat(concat(qualified, ":"), link.layout.selected.facts.names.type(row.type));
    publish(link, binding, key, row.type, value);
}

function publish(link: mut<Link>, binding: Id<Binding>, key: string, type: TypeId, value: ExpressionId): void {
    const name = link.tree.bindings.at(binding).suggestion;
    const maker = link.tree.bindings.add(new Binding(concat("make_", name)));
    const result = valueType(link, type);
    returning(link, maker, result, value);
    const origin = link.plain(intrinsicStaticOrigin);
    const lent = link.plain(new ReadReference(origin, result));
    const place = kept(link, maker, key, result);
    returning(link, binding, lent, place);
}

function kept(link: mut<Link>, maker: Id<Binding>, key: string, result: Id<Type>): ExpressionId {
    const binding = link.runtime(runtimeConstantplace);
    const prefix = link.library(identityModule, identityName);
    let types = new IdList<Type>();
    types.append(result);
    types.append(link.plain(new TextName(key, prefix)));
    types.append(link.plain(maker));
    const args = link.tree.types.run(types);
    const callee = link.tree.addExpression(new Specialize(binding, args));
    const pointer = invoke0(link.tree, callee);
    return load(link.tree, pointer, false);
}

function returning(link: mut<Link>, binding: Id<Binding>, result: Id<Type>, value: ExpressionId): void {
    const last = link.tree.addStatement(new Return(value));
    let statements = new IdList<Statement>();
    statements.append(last);
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(result, null), body, false, null)));
}

function literalKey(link: Link, site: SourceSite, type: TypeId): string {
    const instance = concat(concat(decimal(unitLength(site.instance)), ":"), site.instance);
    const place = concat(concat("literal:", instance), site.source);
    const span = concat(concat(decimal(site.start), "-"), decimal(site.end));
    const suffix = concat(concat(":", span), concat(":", link.layout.selected.facts.names.type(type)));
    return concat(place, suffix);
}

export function declaredPlace(frame: mut<Frame>, id: ModuleConstantId, loan: boolean): ExpressionId {
    const binding = frame.link.constant(id);
    const row = frame.link.program.constant(id);
    const home = frame.link.layout.bits.home(frame.link.program, row.value);
    if (home.same(homeStatic)) {
        return inMemory(frame.link, binding);
    }
    const value = reference(frame.link.tree, binding);
    if (home.same(homeKept)) {
        return callPlace(frame.link.tree, value);
    }
    if (loan && frame.link.program.types.kind(row.type).same(kindString)) {
        return textPlace(frame, row.value, row.type, value);
    }
    return value;
}

// A text literal and a module text both have to become a String before the program takes an address.
function textPlace(frame: mut<Frame>, id: ConstantId, type: TypeId, value: ExpressionId): ExpressionId {
    if (!frame.link.program.types.storageKind(type).same(kindString)) {
        throw new Error("A text loan requires a String");
    }
    const form = valueType(frame.link, type);
    return frame.constantPlace(id, form, value);
}

// A constant as a place. The caller takes its address only for a loan that is stored as a pointer.
export function constantLoan(
    frame: mut<Frame>,
    reading: Reading,
    id: ConstantId,
    expression: ExpressionRef,
    confined: boolean,
): ExpressionId {
    const type = reading.body.expression(expression).type;
    if (loanForm(reading.program, type, false).whole) {
        return constantOperand(frame.link, reading.program, id);
    }
    const row = reading.program.value(id);
    if (is<AggregateConstant>(row)) {
        requireLoanType(frame.link, row.type, type);
    } else if (is<FilledConstant>(row)) {
        requireLoanType(frame.link, row.type, type);
    }
    const home = frame.link.layout.bits.home(reading.program, id);
    if (home.same(homeKept) || (!confined && is<TextConstant>(row))) {
        if (confined) {
            const form = valueType(frame.link, type);
            const value = constantValue(frame.link, reading.program, id);
            return frame.constantPlace(id, form, value);
        }
        const known = frame.link.knownValue(id);
        const accessor = known === null ? frame.link.value(id) : known;
        if (known === null) {
            const key = literalKey(frame.link, reading.body.expression(expression).site, type);
            const made = constantValue(frame.link, reading.program, id);
            publish(frame.link, accessor, key, type, made);
        }
        const callee = reference(frame.link.tree, accessor);
        return callPlace(frame.link.tree, callee);
    }
    if (home.same(homeStatic)) {
        return shared(frame.link, reading.program, id, type);
    }
    const value = constantValue(frame.link, reading.program, id);
    return textPlace(frame, id, type, value);
}

// global_constant[name](), the place of a constant of numbers.
function inMemory(link: mut<Link>, name: Id<Binding>): ExpressionId {
    const callee = link.library("std.builtin.globals", "global_constant");
    const value = link.plain(name);
    let types = new IdList<Type>();
    types.append(value);
    const run = link.tree.types.run(types);
    const special = link.tree.addExpression(new Specialize(callee, run));
    return invoke0(link.tree, special);
}

// An unnamed static constant gets a name in the module that reads it.
function shared(link: mut<Link>, program: Program, id: ConstantId, type: TypeId): ExpressionId {
    const known = link.knownValue(id);
    if (known !== null) {
        return inMemory(link, known);
    }
    const name = link.value(id);
    const form = valueType(link, type);
    const value = constantValue(link, program, id);
    link.item(new ConstantItem(name, form, value));
    return inMemory(link, name);
}

function inputs(link: mut<Link>, program: Program, components: Run<Constant, ProgramPool>): IdList<Expression> {
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < components.count; position += 1) {
        const part = program.at(components, position);
        const value = constantValue(link, program, part);
        parts.append(value);
    }
    return move(parts);
}

// Mojo 1.3 spends most of the build checking a long variadic list literal.
const tableThreshold: uint32 = 512;

function hexWord(output: mut<TextPieces>, word: uint32, width: uint32): void {
    for (let shift = width; shift > 0; shift -= 4) {
        const digit = (word >> (shift - 4)) & 15;
        appendScalar(output, digit < 10 ? 48 + digit : 87 + digit);
    }
}

function numericTable(
    link: mut<Link>,
    program: Program,
    constant: AggregateConstant,
    domain: NumericDomain,
): ExpressionId {
    let digits = createText();
    const width = widthOf(domain);
    const parts = constant.components;
    for (let position: uint32 = 0; position < parts.count; position += 1) {
        const part = program.value(program.at(parts, position));
        if (!is<ScalarConstant>(part)) {
            throw new Error("A number in a constant list must be a scalar");
        }
        const bits = part.value.bits;
        if (width === 128) {
            hexWord(digits, bits.word0, 32);
            hexWord(digits, bits.word1, 32);
        }
        if (width >= 64) {
            hexWord(digits, bits.word2, 32);
        }
        hexWord(digits, bits.word3, width < 32 ? width : 32);
    }
    const type = link.plain(numberKind(domain));
    const data = text(link.tree, finishText(digits));
    return applied(link, runtimeNumericTable, type, data);
}

function aggregate(link: mut<Link>, program: Program, constant: AggregateConstant): ExpressionId {
    const kind = program.types.kind(constant.type);
    if (kind.same(kindUnion)) {
        const part = program.at(constant.components, 0);
        const value = constantValue(link, program, part);
        const arm = activeType(program, constant.type, part);
        if (arm === null) {
            throw new Error("Expected a checked union constant");
        }
        return widenValue(link, arm, constant.type, value, null);
    }
    if (kind.same(kindList) && constant.components.count >= tableThreshold) {
        const element = program.types.argument(constant.type, 0);
        const domain = numeric(program.types.kind(element));
        if (domain !== null) {
            return numericTable(link, program, constant, domain);
        }
    }
    if (kind.same(kindArray) || kind.same(kindList)) {
        const items = inputs(link, program, constant.components);
        return list(link.tree, items);
    }
    const parts = inputs(link, program, constant.components);
    return objectValue(link, constant.type, parts);
}

// Fieldwise construction bypasses every source initializer, including on device.
export function objectValue(link: mut<Link>, type: TypeId, parts: IdList<Expression>): ExpressionId {
    let fields = new IdList<Expression>();
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const field = fieldAt(link.program, type, position);
        if (!field.content.owned()) {
            throw new Error("Expected a fieldwise value without a loan");
        }
        fields.append(fieldInput(link, type, position, parts.at(position)));
    }
    const form = valueType(link, type);
    return newObject(link, type, form, move(fields));
}

// changed(Array[Int32, 5](), [1, 3], [7, 8])
function filled(link: mut<Link>, program: Program, constant: FilledConstant): ExpressionId {
    const type = valueType(link, constant.type);
    const callee = typeValue(link.tree, type);
    const zeros = invoke0(link.tree, callee);
    if (constant.changes.count === 0) {
        return zeros;
    }
    let positions = new IdList<Expression>();
    let values = new IdList<Expression>();
    for (let index: uint32 = 0; index < constant.changes.count; index += 1) {
        const change = program.component(program.at(constant.changes, index));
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
