import type { Cast, Compare, Negate, Scalar } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import { WrappingOperator } from "@names/declarations/core";
import { domainBFloat16, domainFloat16, domainInt128, domainUInt128 } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import { type Calculation, PublishedExpression } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { Choice, Constant, Operate } from "@program/targets/needs/need";
import {
    NumericOperator,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opMultiply,
    opNegate,
    opPositive,
    opPower,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
} from "@syntax/tokens/operators";
import { conversionRule, convertTruncateOrFault, floating, kindString, numeric } from "@types/domains/domains";
import { signedInteger } from "@types/domains/numbers";
import {
    compareIdentity,
    type CompareSubject,
    compareText,
    compareTruth,
    modeWrapping,
    type NumericConversion,
    type NumericOperation,
    PlainSubject,
    Relation,
    relationEqual,
    relationGreater,
    relationLess,
    relationLessEqual,
    relationNotEqual,
} from "@types/domains/operators";
import type { TypeId } from "@types/rows/type-rows";
import { clrHandle, scalarName, storedHandle } from "../../layout/class.js";
import type { Shapes } from "../../layout/size.js";
import {
    Binary,
    Cast as NativeCast,
    Child,
    type Expression,
    Literal,
    Negated,
    NumericCall,
    Reference,
    Syntax,
} from "../../tree/expression.js";
import { NumericMethod } from "../../tree/operator.js";
import type { Type } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { memberText, numberText, pointOf, questionAt } from "../types/question.js";

export function comparison(frame: mut<Frame>, source: Source, id: ExpressionRef, left: uint32, right: uint32): uint32 {
    const node: borrow<PublishedExpression> = source.body.expression(id).kind;
    if (!is<Compare<Use>>(node)) {
        throw new Error("Expected a comparison");
    }
    const shapes: borrow<Shapes> = source.layout.shapes;
    const type = source.body.expression(node.left.expression).type;
    if (source.program.types.open(type)) {
        const asked = questionAt(shapes, source.body, pointOf(source.body, id), fact => is<Operate>(fact));
        const member = asked === null ? null : memberText(shapes, frame.scopes, source.body, asked);
        if (member !== null) {
            const prefix = node.relation.same(relationNotEqual) ? "!" : "";
            return frame.add(new Syntax([`${prefix}${member}(`, ", ", ")"], [left, right]));
        }
    }
    return frame.add(compared(source.program, type, new Comparison(node.relation, node.subject), left, right));
}

export class Comparison {
    readonly relation: Relation;
    readonly subject: CompareSubject;

    constructor(relation: Relation, subject: CompareSubject) {
        this.relation = relation;
        this.subject = subject;
    }
}

// What the operator reads of two values of a closed type.
export function subjectOf(program: Program, type: TypeId): CompareSubject {
    const kind = program.types.kind(type);
    return (
        numeric(kind) ??
        (kind.same(kindString) ? compareText : scalarName(kind) !== null ? compareTruth : compareIdentity)
    );
}

export function compared(program: Program, type: TypeId, asked: Comparison, left: uint32, right: uint32): Expression {
    const relation = asked.relation;
    const subject = asked.subject;
    let value = new Binary(new Child(left), symbol(relation), new Child(right), null, false);
    if (!is<PlainSubject>(subject)) {
        value.floating = floating(subject);
        return move(value);
    }
    if (subject.same(compareIdentity)) {
        if (storedHandle(program, type) || clrHandle(program, type)) {
            const prefix = relation.same(relationEqual) ? "" : "!";
            return new Syntax([`${prefix}global::System.Object.ReferenceEquals(`, ", ", ")"], [left, right]);
        }
        value.pointerIdentity = true;
    }
    value.text = subject.same(compareText);
    return move(value);
}

function symbol(relation: Relation): string {
    return relation.same(relationEqual)
        ? "=="
        : relation.same(relationNotEqual)
          ? "!="
          : relation.same(relationLess)
            ? "<"
            : relation.same(relationGreater)
              ? ">"
              : relation.same(relationLessEqual)
                ? "<="
                : ">=";
}

export function binaryNumber(
    frame: mut<Frame>,
    source: Source,
    node: Scalar<Use>,
    left: uint32,
    right: uint32 | null,
): uint32 {
    return operation(frame, node.operation, left, right);
}

// A test of the type of a parameter: default(TIsText).IsText(value). Null if the types are closed.
export function choice(frame: mut<Frame>, source: Source, id: ExpressionRef, value: uint32): uint32 | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const asked = questionAt(shapes, source.body, pointOf(source.body, id), fact => is<Choice>(fact));
    if (asked === null) {
        return null;
    }
    const member = memberText(shapes, frame.scopes, source.body, asked);
    if (member === null) {
        throw new Error("A test of a parameter without its requirement");
    }
    return frame.add(new Syntax([`${member}(`, ")"], [value]));
}

// A number that is a parameter, or is computed from one: default(N).Value. Null for any other literal.
export function parameterNumber(frame: mut<Frame>, source: Source, id: ExpressionRef): uint32 | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const asked = questionAt(shapes, source.body, pointOf(source.body, id), fact => is<Constant>(fact));
    if (asked === null) {
        return null;
    }
    const text = numberText(shapes, frame.scopes, source.body, asked);
    return frame.add(new Syntax([text], []));
}

// An operation on a type parameter: default(TAdd).Add(left, right), or the operator if .NET has an interface for it.
export function calculation(
    frame: mut<Frame>,
    source: Source,
    node: Calculation,
    left: uint32,
    right: uint32 | null,
): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const asked = questionAt(shapes, source.body, node.compute, fact => is<Operate>(fact));
    if (asked === null) {
        throw new Error("An operation on a parameter without its requirement");
    }
    const member = memberText(shapes, frame.scopes, source.body, asked);
    if (member !== null) {
        return right === null
            ? frame.add(new Syntax([`${member}(`, ")"], [left]))
            : frame.add(new Syntax([`${member}(`, ", ", ")"], [left, right]));
    }
    const form = node.operation.form;
    if (is<NumericOperator | WrappingOperator>(form)) {
        const operator = is<WrappingOperator>(form) ? form.operator : form;
        const sign = genericOperator(operator);
        if (right === null || sign === null) {
            throw new Error("An operator without an interface of .NET");
        }
        return frame.add(new Binary(new Child(left), sign, new Child(right), null, is<WrappingOperator>(form)));
    }
    if (is<Relation>(form)) {
        if (right === null) {
            throw new Error("A comparison of one value");
        }
        return frame.add(new Binary(new Child(left), symbol(form), new Child(right), null, false));
    }
    return frame.add(new Syntax([`${frame.type.keyword}.CreateTruncating(`, ")"], [left]));
}

function genericOperator(op: NumericOperator): string | null {
    if (op.same(opAdd)) {
        return "+";
    }
    if (op.same(opSubtract)) {
        return "-";
    }
    if (op.same(opMultiply)) {
        return "*";
    }
    if (op.same(opDivide)) {
        return "/";
    }
    return op.same(opRemainder) ? "%" : null;
}

export function unaryNumber(frame: mut<Frame>, source: Source, node: Negate<Use>, value: uint32): uint32 {
    return frame.add(new Negated(new Child(value)));
}

// An unchecked context also reaches expressions in arguments. End it at
// a value already read, a literal, or a modular operation with isolated inputs.
function isolate(frame: Frame, index: uint32): boolean {
    const value: borrow<Expression> = frame.routine.expressions[index];
    if (is<Binary>(value)) {
        return !value.modular;
    }
    if (is<NativeCast>(value)) {
        return !value.modular;
    }
    return !is<Reference | Literal>(value);
}

export function conversion(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    const row = node.numeric;
    if (row === null) {
        throw new Error("Expected a numeric conversion");
    }
    const modular = row.policy.same(modeWrapping);
    const held = modular && isolate(frame, value) ? frame.keep(value) : value;
    return frame.add(converted(frame.type, row, held));
}

// The conversion of a value that stands in a local or that no other operation can reach.
export function converted(type: Type, row: NumericConversion, operand: uint32): NativeCast {
    const truncate = conversionRule(row.from, row.to).same(convertTruncateOrFault);
    const modular = row.policy.same(modeWrapping);
    let cast = new NativeCast(type, "", new Child(operand), truncate, modular);
    if (
        (type.small() || type.keyword === "float" || type.keyword === "double") &&
        (row.from.same(domainInt128) || row.from.same(domainUInt128))
    ) {
        cast.via = row.from.same(domainInt128) ? "global::System.Int128" : "global::System.UInt128";
    } else if (type.small()) {
        cast.via = floating(row.from) ? "double" : signedInteger(row.from) ? "long" : "ulong";
    } else if (row.from.same(domainBFloat16) || row.from.same(domainFloat16)) {
        cast.via = "double";
    }
    return move(cast);
}

export function operation(frame: mut<Frame>, row: NumericOperation, left: uint32, right: uint32 | null): uint32 {
    const modular = row.policy.same(modeWrapping);
    if (!modular || (right !== null && arithmetic(row) === null)) {
        const plain = right !== null && plainDivisor(frame, row, right);
        return frame.add(computed(frame.type, row, new Operands(left, right, plain)));
    }
    const keepRight = right !== null && isolate(frame, right);
    const first = keepRight || isolate(frame, left) ? frame.keep(left) : left;
    const second = keepRight && right !== null ? frame.keep(right) : right;
    return frame.add(computed(frame.type, row, new Operands(first, second, false)));
}

export class Operands {
    readonly left: uint32;
    readonly right: uint32 | null;
    // The divisor is a literal that cannot fail.
    readonly plain: boolean;

    constructor(left: uint32, right: uint32 | null, plain: boolean) {
        this.left = left;
        this.right = right;
        this.plain = plain;
    }
}

// The operation on values that stand in locals or that no other operation can reach.
export function computed(type: Type, row: NumericOperation, inputs: Operands): Expression {
    const modular = row.policy.same(modeWrapping);
    const left = inputs.left;
    const right = inputs.right;
    if (right === null) {
        const op = row.operator;
        if (!op.same(opPositive) && !op.same(opNegate) && !op.same(opComplement)) {
            throw new Error("Unknown unary numeric operation");
        }
        const symbol = op.same(opPositive) ? "+" : op.same(opNegate) ? "-" : "\u007e";
        return new NativeCast(type, symbol, new Child(left), false, modular);
    }
    const op = arithmetic(row);
    if (op !== null) {
        return new Binary(new Child(left), op, new Child(right), type, modular);
    }
    if ((row.operator.same(opDivide) || row.operator.same(opRemainder)) && inputs.plain) {
        const sign = row.operator.same(opDivide) ? "/" : "%";
        return new Binary(new Child(left), sign, new Child(right), type, false);
    }
    const method = numericMethod(row);
    if (method === null) {
        throw new Error("Unknown binary numeric operation");
    }
    return new NumericCall(method, type, new Child(left), new Child(right));
}

// Only zero and the least value by minus one can fail. The test takes a few more literals for minus one.
function plainDivisor(frame: Frame, row: NumericOperation, right: uint32): boolean {
    const value: borrow<Expression> = frame.routine.expressions[right];
    if (!is<Literal>(value)) {
        return false;
    }
    const bits = value.bits;
    if (!signedInteger(row.domain)) {
        return bits.word0 !== 0 || bits.word1 !== 0 || bits.word2 !== 0 || bits.word3 !== 0;
    }
    return bits.word3 !== 0 && bits.word3 !== 255 && bits.word3 !== 65535 && bits.word3 !== 4294967295;
}

export function arithmetic(row: NumericOperation): string | null {
    const op = row.operator;
    if (op.same(opAdd)) {
        return "+";
    }
    if (op.same(opSubtract)) {
        return "-";
    }
    if (op.same(opMultiply)) {
        return "*";
    }
    if (op.same(opBitAnd)) {
        return "&";
    }
    if (op.same(opBitOr)) {
        return "|";
    }
    if (op.same(opBitXor)) {
        return "^";
    }
    if (floating(row.domain)) {
        if (op.same(opDivide)) {
            return "/";
        }
        if (op.same(opRemainder)) {
            return "%";
        }
    }
    return null;
}

function numericMethod(row: NumericOperation): NumericMethod | null {
    const op = row.operator;
    if (op.same(opPower)) {
        return new NumericMethod(
            floating(row.domain) ? "Pow" : row.policy.same(modeWrapping) ? "WrappingPower" : "Power",
        );
    }
    if (op.same(opDivide)) {
        return new NumericMethod("Divide");
    }
    if (op.same(opRemainder)) {
        return new NumericMethod("Remainder");
    }
    if (op.same(opShiftLeft)) {
        return new NumericMethod("Left");
    }
    if (op.same(opShiftRight)) {
        return new NumericMethod("Right");
    }
    if (op.same(opShiftRightUnsigned)) {
        return new NumericMethod("RightLogical");
    }
    return null;
}
