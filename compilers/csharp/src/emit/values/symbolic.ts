// A constant whose value can come from a parameter of a generic function: default(N).Value for a number known at compile
// time and for the identity of a type, and T.CreateTruncating(1) for a number of the type T.
import type { ConstantId } from "@core/storage/constant";
import { InstanceKey } from "@core/storage/key";
import { domainInt128, domainInt32 } from "@names/declarations/standard";
import { NumericBits } from "@platform/bits";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { SymbolicLiteral } from "@program/targets/control/events";
import type { Requirements } from "@program/targets/needs/carry";
import type { Need, Site } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import { OpenNumber } from "@types/builtins/open-numbers";
import { numeric } from "@types/domains/domains";
import { Scalar } from "@types/domains/value";
import { scalarLiteral } from "../../layout/shape.js";
import type { Shapes } from "../../layout/size.js";
import { armType } from "../../layout/typing.js";
import { type Literal, Syntax } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { memberText, numberText, Question } from "../types/question.js";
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
