import { type SyntaxForm, formAdd, formAmpAssign, formAssign, formBitAnd, formBitOr, formBitXor, formBlock,
    formBreak, formComplement, formContinue, formDivide, formFloatLiteral, formGreater, formGreaterEqual,
    formGroupedExpression, formIntegerLiteral, formLess, formLessEqual, formMinusAssign, formMultiply,
    formOriginMap, formPercentAssign, formPipeAssign, formPlusAssign, formRemainder, formReturn, formShiftLeft,
    formShiftLeftAssign, formShiftRight, formShiftRightAssign, formSlashAssign, formStarAssign, formSubtract,
    formUnaryMinus, formUnaryPlus, formXorAssign } from "./forms.js";
import { type Terminal, tokenAssign, tokenPlusAssign, tokenMinusAssign, tokenStarAssign, tokenSlashAssign,
    tokenPercentAssign, tokenXorAssign, tokenAmpAssign, tokenPipeAssign, tokenShiftLeftAssign,
    tokenShiftRightAssign } from "./terminals.js";
import { comparison, type NumericOperator, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr,
    opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual, opGreater, opGreaterEqual, opPositive, opNegate,
    opComplement } from "../model/operators.js";
import type { Span } from "../source/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";

export function assignment(token: Terminal): SyntaxForm | null {
    if (token.same(tokenAssign)) return formAssign;
    if (token.same(tokenPlusAssign)) return formPlusAssign;
    if (token.same(tokenMinusAssign)) return formMinusAssign;
    if (token.same(tokenStarAssign)) return formStarAssign;
    if (token.same(tokenSlashAssign)) return formSlashAssign;
    if (token.same(tokenPercentAssign)) return formPercentAssign;
    if (token.same(tokenXorAssign)) return formXorAssign;
    if (token.same(tokenAmpAssign)) return formAmpAssign;
    if (token.same(tokenPipeAssign)) return formPipeAssign;
    if (token.same(tokenShiftLeftAssign)) return formShiftLeftAssign;
    if (token.same(tokenShiftRightAssign)) return formShiftRightAssign;
    return null;
}

export function numericOperator(kind: SyntaxForm): NumericOperator | null {
    if (kind.same(formUnaryPlus)) return opPositive;
    if (kind.same(formUnaryMinus)) return opNegate;
    if (kind.same(formComplement)) return opComplement;
    if (kind.same(formAdd)) return opAdd;
    if (kind.same(formSubtract)) return opSubtract;
    if (kind.same(formMultiply)) return opMultiply;
    if (kind.same(formDivide)) return opDivide;
    if (kind.same(formRemainder)) return opRemainder;
    if (kind.same(formBitAnd)) return opBitAnd;
    if (kind.same(formBitOr)) return opBitOr;
    if (kind.same(formBitXor)) return opBitXor;
    if (kind.same(formShiftLeft)) return opShiftLeft;
    if (kind.same(formShiftRight)) return opShiftRight;
    if (kind.same(formLess)) return opLess;
    if (kind.same(formLessEqual)) return opLessEqual;
    if (kind.same(formGreater)) return opGreater;
    if (kind.same(formGreaterEqual)) return opGreaterEqual;
    return null;
}

export function numericSyntax(kind: SyntaxForm): boolean {
    if (kind.same(formIntegerLiteral) || kind.same(formFloatLiteral) || kind.same(formGroupedExpression)) return true;
    const operation = numericOperator(kind);
    return operation !== null && !comparison(operation);
}

export class Completion implements ImplicitlyCopyable {
    readonly form: SyntaxForm;
    readonly span: Span;
    readonly width: uint32;
    readonly literalOnly: boolean;

    constructor(form: SyntaxForm, span: Span, width: uint32, literalOnly: boolean) {
        this.literalOnly = literalOnly;
        this.form = form;
        this.span = span;
        this.width = width;
    }
}

export class Completions {
    private events: List<Completion>;
    private decoded: List<string | null>;

    constructor() {
        this.events = createList<Completion>();
        this.decoded = createList<string | null>();
    }

    count(): uint32 { return rowCount(this.events); }
    at(position: uint32): Completion { return rowAt(this.events, position); }
    lastEnd(): uint32 { return this.at(this.count() - 1).span.end(); }

    text(this: mut<Completions>, form: SyntaxForm, span: Span, decoded: string | null): void {
        if (!form.text()) throw new Error("Expected a text event");
        appendRow(this.decoded, decoded);
        appendRow(this.events, new Completion(form, span, 1, false));
    }

    decodedText(position: uint32): string | null { return rowAt(this.decoded, position); }

    textCount(): uint32 { return rowCount(this.decoded); }

    discard(this: mut<Completions>, first: uint32, text: uint32): void {
        while (rowCount(this.events) > first) popRow(this.events);
        while (rowCount(this.decoded) > text) popRow(this.decoded);
    }

    leaf(this: mut<Completions>, form: SyntaxForm, span: Span): void {
        if (!form.leaf()) throw new Error("Expected a leaf event");
        appendRow(this.events, new Completion(form, span, 1, numericSyntax(form)));
    }

    close(this: mut<Completions>, form: SyntaxForm, span: Span, first: uint32): void {
        if (!form.enclosing()) throw new Error("Expected an enclosing event");
        const end = this.count();
        if (first > end || (first === end && !form.same(formReturn) && !form.same(formBreak) && !form.same(formContinue)
            && !form.same(formBlock) && !form.same(formOriginMap))) throw new Error("Missing child");
        let literalOnly = numericSyntax(form);
        let cursor = end;
        while (literalOnly && cursor > first) {
            const child = rowAt(this.events, cursor - 1);
            literalOnly = child.literalOnly;
            cursor -= child.width;
        }
        appendRow(this.events, new Completion(form, span, end - first + 1, literalOnly));
    }
}
