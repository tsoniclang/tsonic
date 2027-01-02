// A constant whose value can come from a parameter of a generic function: default(N).Value for a number known at compile
// time and for the identity of a type, and T.CreateTruncating(1) for a number of the type T.
import { Id } from "@base/identity/id";
import type { ConstantId } from "@core/storage/constant";
import { InstanceKey } from "@core/storage/key";
import { domainInt128, domainInt32 } from "@names/declarations/standard";
import { NumericBits } from "@platform/bits";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Computed, SymbolicLiteral } from "@program/targets/control/events";
import type { Requirements } from "@program/targets/needs/carry";
import { type Evaluated, type Evaluation, ExcludedValue } from "@program/targets/needs/evaluations";
import { Constant, type Fact, type Need, type Requirement, type Site } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import { OpenNumber } from "@types/builtins/open-numbers";
import { numeric } from "@types/domains/domains";
import { Scalar } from "@types/domains/value";
import type { Types } from "@types/formation/formation";
import { TypeId } from "@types/rows/type-rows";
import { scalarLiteral } from "../../layout/shape.js";
import type { Shapes } from "../../layout/size.js";
import { Written } from "../../layout/scopes.js";
import { armType, itemType } from "../../layout/typing.js";
import { type Literal, Syntax } from "../../tree/expression.js";
import { slotName } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { memberText, numberText, parameterNumber, Question } from "../types/question.js";
import { constantOperand } from "./constant.js";

// A constant of the source at any place that reads one: a literal, a bound, a saved index or a value that is put back.
export function constantValue(frame: mut<Frame>, source: Source, value: ConstantId | SymbolicLiteral): uint32 {
    if (is<SymbolicLiteral>(value)) {
        return symbolic(frame, source, value);
    }
    const operand = constantOperand(source.layout.shapes, value);
    if (operand === null) {
        throw new Error("Unrepresentable selected constant");
    }
    return frame.add(move(operand));
}

function symbolic(frame: mut<Frame>, source: Source, literal: SymbolicLiteral): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const value = literal.value;
    if (is<Computed>(value)) {
        return evaluated(frame, source, value);
    }
    if (is<InstanceKey>(value)) {
        throw new Error("A generic function as a value with the parameters of its caller");
    }
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const own = shapes.table.routines.owner(source.body.number);
    const need = own === null ? null : requirements.declared().literal(own, literal);
    if (need === null) {
        throw new Error("A constant of a parameter without its requirement");
    }
    if (is<OpenNumber>(value)) {
        return openNumber(frame, source.program, value, requirements.range(need));
    }
    frame.type = armType(shapes, value.type);
    const site = siteIn(requirements.need(need), shapes.table.routines.path(source.body.number));
    const question = new Question(need, site);
    const member = memberText(shapes, frame.scopes, source.body, question);
    const text = member === null ? numberText(shapes, frame.scopes, source.body, question) : member.with("") + "()";
    return frame.add(new Syntax([text], []));
}

// comptime(size<T>()) has one value for each T: typeof(T) == typeof(int) ? 4U : 8U. .NET knows T and keeps one of them.
function evaluated(frame: mut<Frame>, source: Source, value: Computed): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const row: borrow<Evaluation> = shapes.table.generics.asked.requirements.evaluations.at(value);
    let known = new Map<string, uint32>();
    let values: ConstantId[] = [];
    let tests: string[] = [];
    for (let i: uint32 = 0; i < rowCount(row.rows); i += 1) {
        const item: borrow<Evaluated> = rowAt(row.rows, i);
        const result = item.result;
        if (is<ExcludedValue>(result)) {
            continue;
        }
        const test = argumentTest(frame, source, row, item);
        const prior = known.get(test);
        if (prior !== null) {
            if (prior !== result.position) {
                throw new Error("Two types of the source with one name in C# and different values");
            }
            continue;
        }
        known.set(test, result.position);
        let at: uint32 = 0;
        while (at < values.len() && !values[at].same(result)) {
            at += 1;
        }
        if (at === values.len()) {
            values.push(result);
            tests.push(test);
        } else {
            tests[at] = `${tests[at]} || ${test}`;
        }
    }
    if (values.len() === 0) {
        return frame.add(new Syntax([`default(${frame.type.keyword})!`], []));
    }
    let parts: string[] = [];
    let children: uint32[] = [];
    let text = values.len() === 1 ? "" : "(";
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        const last = i + 1 === values.len();
        parts.push(last ? text : `${text}${tests[i]} ? `);
        children.push(constantValue(frame, source, values[i]));
        text = " : ";
    }
    if (children.len() === 1) {
        return children[0];
    }
    parts.push(")");
    return frame.add(new Syntax(move(parts), move(children)));
}

// typeof(T) == typeof(int) && default(N).Value == 4U
function argumentTest(frame: mut<Frame>, source: Source, row: Evaluation, item: Evaluated): string {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const types: borrow<Types> = source.program.types;
    let tests: string[] = [];
    for (let i: uint32 = 0; i < row.parameters.count(); i += 1) {
        const parameter = row.parameters.at(i);
        const actual = item.actuals.at(i);
        const number = types.size(actual);
        if (number !== null) {
            tests.push(`${staticNumber(frame, source, parameter)} == ${number}U`);
            continue;
        }
        const own = slotName(itemType(shapes, frame.scopes, new Written(parameter, 0)));
        const given = slotName(itemType(shapes, frame.scopes, new Written(actual, 0)));
        tests.push(`typeof(${own}) == typeof(${given})`);
    }
    return tests.join(" && ");
}

// The number N of the written definition or of its class.
function staticNumber(frame: mut<Frame>, source: Source, parameter: TypeId): string {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    for (let i: uint32 = 0; i < requirements.count(); i += 1) {
        const id = new Id<Requirement>(i);
        const row: borrow<Requirement> = requirements.at(id);
        const fact: borrow<Fact> = requirements.need(row.need).fact;
        const subject = row.subject;
        if (is<Constant>(fact) && !fact.identity && is<TypeId>(subject) && subject.same(parameter)) {
            const text = parameterNumber(shapes, frame.scopes, row.need);
            if (text !== null) {
                return text;
            }
        }
    }
    throw new Error("A computed value of a number that its definition does not take");
}

// A requirement has one term, so each of its sites in a body has the same supplier.
function siteIn(need: Need, path: uint32): Site {
    for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
        const site = rowAt(need.sites, i);
        if (site.path === path) {
            return site;
        }
    }
    throw new Error("A constant that its body does not read");
}

// T.CreateTruncating(1). A fraction has other bits in a smaller type, and .NET sees at compile time which type T is:
// typeof(T) == typeof(float) ? T.CreateTruncating(0.1F) : T.CreateTruncating(0.1).
function openNumber(frame: mut<Frame>, program: Program, value: OpenNumber, range: Range): uint32 {
    const type = frame.type.keyword;
    const whole = wholeNumber(value.value(domainInt128));
    if (whole !== null) {
        const literal = frame.add(whole);
        return frame.add(new Syntax([`${type}.CreateTruncating(`, ")"], [literal]));
    }
    let text: string[] = [""];
    let values: uint32[] = [];
    for (let i: uint32 = 0; i < range.types.count(); i += 1) {
        const domain = numeric(program.types.kind(range.types.at(i)));
        const literal = domain === null ? null : scalarLiteral(value.value(domain));
        if (literal === null) {
            throw new Error("A number without a literal in C#");
        }
        const test = i + 1 === range.types.count() ? "" : `typeof(${type}) == typeof(${literal.type.keyword}) ? `;
        const before = i === 0 && !test.isEmpty() ? "(" : "";
        text[i] = `${text[i]}${before}${test}${type}.CreateTruncating(`;
        text.push(test.isEmpty() ? (i === 0 ? ")" : "))") : ") : ");
        values.push(frame.add(literal));
    }
    return frame.add(new Syntax(move(text), move(values)));
}

// Null for a number with a fraction. A small one is an int in C#.
function wholeNumber(value: Scalar): Literal | null {
    const domain = numeric(value.kind);
    if (domain === null || !domain.same(domainInt128)) {
        return null;
    }
    const bits = value.bits;
    const all: uint32 = 0xffff_ffff;
    const sign: uint32 = bits.word3 >> 31 === 0 ? 0 : all;
    const small = bits.word0 === sign && bits.word1 === sign && bits.word2 === sign;
    return scalarLiteral(small ? Scalar.number(domainInt32, new NumericBits(0, 0, 0, bits.word3)) : value);
}
