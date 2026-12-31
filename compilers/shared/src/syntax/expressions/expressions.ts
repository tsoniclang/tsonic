import { Child, Siblings } from "../nodes/children.js";
import { bindingNameRole } from "../tokens/leaves.js";
import { arrowParameterRole } from "../tokens/declaration-roles.js";
import { assignment } from "../tokens/assignment.js";
import {
    AssignmentOperator,
    UnaryOperator,
    unaryGroupedExpression,
    BinaryOperator,
    binaryPower,
} from "../tokens/operation-roles.js";
import { parameter } from "../events/declaration-data.js";
import { expression } from "../tree/expression-data.js";
import { Spread } from "../nodes/expression.js";
import { arrowBeforeAlternative, beginsArrow, beginsAsync } from "../grammar/lookahead.js";
import { chargeExpression, chargeParameter } from "../../diagnostics/dimensions.js";
import {
    type Terminal,
    tokenArrow,
    tokenColon,
    tokenComma,
    tokenDot,
    tokenLBrace,
    tokenLBracket,
    tokenLParen,
    tokenLess,
    tokenOther,
    tokenQuestion,
    tokenRBrace,
    tokenRBracket,
    tokenRParen,
    tokenName,
    tokenSlash,
    tokenSlashAssign,
    tokenSpread,
    tokenTemplate,
} from "../tokens/terminals.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { Children, Spelling, type Completion, type Completions } from "../events/events.js";
import { failure, unsupported, keyword, selection, reserved } from "../grammar/grammar.js";
import { FunctionModifier } from "../tokens/modifier.js";
import { TextLiteral } from "../nodes/production.js";
import { patternLiteral } from "../nodes/pattern.js";
import type { Scanner, TemplatePiece } from "../tokens/scan.js";
import {
    type Operation,
    matches,
    ArrowHead,
    CallHead,
    openArray,
    openConditional,
    openConstruct,
    openField,
    openIndex,
    openRecord,
    openSpread,
    openTemplate,
    allowsArrow,
    binary,
    mixedCoalescing,
    prefix,
    priority,
    signedPower,
} from "../grammar/precedence.js";
import { arrowInputs, callAngles, construction, InputsAt, operand } from "./operands.js";
import { fieldName } from "./records.js";
import type { ReadExpression } from "../grammar/types.js";

class Operator implements ImplicitlyCopyable {
    readonly form: Operation;
    readonly first: uint32;
    readonly start: uint32;
    readonly underQuestion: boolean;

    constructor(form: Operation, first: uint32, start: uint32, underQuestion: boolean) {
        this.underQuestion = underQuestion;
        this.form = form;
        this.first = first;
        this.start = start;
    }
}

// Only a question awaiting its colon can consume the alternative.
class Question implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly start: uint32;

    constructor(first: uint32, start: uint32) {
        this.first = first;
        this.start = start;
    }
}

type Pending = Operator | Question;

// What an expression waits for, while the block of an arrow inside of it is read.
export class Frames {
    directive: boolean;
    readonly outer: uint32;
    rows: List<Pending>;

    constructor(outer: uint32) {
        this.outer = outer;
        this.directive = false;
        this.rows = createList<Pending>();
    }
}

function bindingName(event: Completion): boolean {
    const data = event.data;
    return is<Spelling>(data) && data.role.same(bindingNameRole);
}

// What ends a list of expressions, or null if this is no list.
function listEnd(form: Operation): Terminal | null {
    if (matches(form, openArray)) {
        return tokenRBracket;
    }
    return matches(form, openConstruct) || is<CallHead>(form) ? tokenRParen : null;
}

// Whether this ends the value of a field or `...list`.
function endsPart(top: Operation, token: Terminal): boolean {
    if (matches(top, openSpread)) {
        return (
            token.same(tokenComma) || token.same(tokenRParen) || token.same(tokenRBracket) || token.same(tokenRBrace)
        );
    }
    return matches(top, openField) && (token.same(tokenComma) || token.same(tokenRBrace));
}

function reduces(top: Operation, infix: BinaryOperator | null, token: Terminal): boolean {
    if (priority(top) === 0) {
        return false;
    }
    if (
        infix !== null &&
        (priority(top) < priority(infix) ||
            (infix.same(binaryPower) && is<BinaryOperator>(top) && top.same(binaryPower)))
    ) {
        return false;
    }
    return !token.same(tokenQuestion) || (!matches(top, openConditional) && !is<ArrowHead | AssignmentOperator>(top));
}

class ExpressionParser {
    private scanner: mut<Scanner, scanner>;
    private events: mut<Completions, events>;
    private frames: mut<Frames, frames>;
    private reports: mut<Reports, reports>;
    private needOperand: boolean;

    constructor(scanner: mut<Scanner>, events: mut<Completions>, frames: mut<Frames>, reports: mut<Reports>) {
        this.scanner = scanner;
        this.events = events;
        this.needOperand = rowCount(frames.rows) === 0;
        this.frames = frames;
        this.reports = reports;
    }

    private depth(): uint32 {
        return this.frames.outer + rowCount(this.frames.rows);
    }

    private next(this: mut<ExpressionParser>): boolean {
        return this.scanner.scan(this.reports);
    }

    private open(): Operator | null {
        if (rowCount(this.frames.rows) === 0) {
            return null;
        }
        const top = rowAt(this.frames.rows, rowCount(this.frames.rows) - 1);
        return is<Operator>(top) ? top : null;
    }

    // Only grouping can intervene between an arrow and its assignment body.
    private arrowBody(): boolean {
        for (let i = rowCount(this.frames.rows); i > 0; i -= 1) {
            const frame = rowAt(this.frames.rows, i - 1);
            if (!is<Operator>(frame)) {
                return false;
            }
            const form = frame.form;
            if (is<ArrowHead>(form)) {
                return true;
            }
            if (!is<UnaryOperator>(form) || !form.same(unaryGroupedExpression)) {
                return false;
            }
        }
        return false;
    }

    private underQuestion(): boolean {
        if (rowCount(this.frames.rows) === 0) {
            return false;
        }
        const top = rowAt(this.frames.rows, rowCount(this.frames.rows) - 1);
        if (is<Question>(top)) {
            return true;
        }
        return top.underQuestion;
    }

    private head(
        this: mut<ExpressionParser>,
        form: UnaryOperator,
        open: Operation | null,
        read: ReadExpression,
    ): boolean {
        const depth = this.depth();
        if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
            return false;
        }
        const first = this.events.count();
        const start = this.scanner.start();
        if (form.same(unaryGroupedExpression) && allowsArrow(open)) {
            const nested = this.underQuestion();
            if (nested ? arrowBeforeAlternative(this.scanner) : beginsArrow(this.scanner)) {
                return this.arrow(start, null, nested, read);
            }
        }
        appendRow<Pending>(this.frames.rows, new Operator(form, first, start, false));
        return this.next();
    }

    // The scanner stands at the parenthesis before the parameters.
    private arrow(
        this: mut<ExpressionParser>,
        start: uint32,
        suspension: FunctionModifier | null,
        nested: boolean,
        read: ReadExpression,
    ): boolean {
        const depth = this.depth();
        const first = this.events.count();
        const head = arrowInputs(this.scanner, this.events, this.reports, new InputsAt(depth + 1, suspension), read);
        if (head === null) {
            return false;
        }
        appendRow<Pending>(this.frames.rows, new Operator(head, first, start, nested));
        return true;
    }

    // The scanner stands behind the only parameter.
    private single(this: mut<ExpressionParser>, start: uint32, suspension: FunctionModifier | null): boolean {
        const first = this.events.count() - 1;
        const name = this.events.at(first).span;
        const depth = this.depth();
        if (!this.reports.enter(chargeExpression, depth, name) || !this.reports.admitNodes(chargeParameter, 1, name)) {
            return false;
        }
        const nested = this.underQuestion();
        const head = new ArrowHead(new Siblings(0, 1), null, suspension);
        appendRow<Pending>(this.frames.rows, new Operator(head, first, start, nested));
        const data = parameter(new Children(this.events, first), arrowParameterRole);
        this.events.close(move(data), name, first);
        return this.next();
    }

    private asynchronous(this: mut<ExpressionParser>, open: Operation | null, read: ReadExpression): boolean {
        const word = this.scanner.span();
        const modifier = new FunctionModifier(word, null);
        if (!this.next()) {
            return false;
        }
        if (this.scanner.kind().same(tokenLParen)) {
            const depth = this.depth();
            if (!this.reports.enter(chargeExpression, depth, word)) {
                return false;
            }
            const nested = this.underQuestion();
            return this.arrow(word.start(), modifier, nested, read);
        }
        if (reserved(this.scanner)) {
            return unsupported(this.scanner, this.reports, "Expression");
        }
        return operand(this.scanner, this.events, open, this.reports) && this.single(word.start(), modifier);
    }

    private primary(this: mut<ExpressionParser>, read: ReadExpression): boolean {
        const depth = this.depth();
        if (keyword(this.scanner, "new")) {
            const first = this.events.count();
            const start = this.scanner.start();
            if (!construction(this.scanner, this.events, depth, read, this.reports)) {
                return false;
            }
            appendRow<Pending>(this.frames.rows, new Operator(openConstruct, first, start, false));
            return true;
        }
        const frame = this.open();
        const open = frame === null ? null : frame.form;
        const last = open === null ? null : listEnd(open);
        if (frame !== null && last !== null && this.scanner.kind().same(last)) {
            popRow(this.frames.rows);
            const data = expression(frame.form, new Children(this.events, frame.first));
            this.events.close(move(data), this.scanner.range(frame.start, this.scanner.end()), frame.first);
            this.needOperand = false;
            return this.next();
        }
        if (this.scanner.kind().same(tokenLBracket)) {
            if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
                return false;
            }
            const first = this.events.count();
            const start = this.scanner.start();
            appendRow<Pending>(this.frames.rows, new Operator(openArray, first, start, false));
            return this.next();
        }
        if (this.scanner.kind().same(tokenSpread) && open !== null && listEnd(open) !== null) {
            if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
                return false;
            }
            const first = this.events.count();
            const start = this.scanner.start();
            appendRow<Pending>(this.frames.rows, new Operator(openSpread, first, start, false));
            return this.next();
        }
        if (this.scanner.kind().same(tokenLBrace)) {
            return this.record();
        }
        if (this.scanner.kind().same(tokenTemplate)) {
            return this.template();
        }
        if (this.scanner.kind().same(tokenSlash) || this.scanner.kind().same(tokenSlashAssign)) {
            return this.pattern();
        }
        if (keyword(this.scanner, "async") && allowsArrow(open)) {
            const nested = this.underQuestion();
            if (beginsAsync(this.scanner, nested)) {
                return this.asynchronous(open, read);
            }
        }
        const form = prefix(this.scanner);
        if (form !== null) {
            return this.head(form, open, read);
        }
        if (!operand(this.scanner, this.events, open, this.reports)) {
            return false;
        }
        const first = this.events.count() - 1;
        if (!this.scanner.kind().same(tokenArrow) || !bindingName(this.events.at(first))) {
            this.needOperand = false;
            return true;
        }
        const start = this.events.at(first).span.start();
        return this.single(start, null);
    }

    private record(this: mut<ExpressionParser>): boolean {
        const depth = this.depth();
        if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
            return false;
        }
        const first = this.events.count();
        const start = this.scanner.start();
        appendRow<Pending>(this.frames.rows, new Operator(openRecord, first, start, false));
        return this.next() && this.field();
    }

    // The scanner stands at a field, or at `...` with a value whose fields go here.
    private field(this: mut<ExpressionParser>): boolean {
        const first = this.events.count();
        const start = this.scanner.start();
        if (this.scanner.kind().same(tokenSpread)) {
            const depth = this.depth();
            if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
                return false;
            }
            appendRow<Pending>(this.frames.rows, new Operator(openSpread, first, start, false));
            this.needOperand = true;
            return this.next();
        }
        const complete = fieldName(this.scanner, this.events, this.frames.directive, this.reports);
        if (complete === null) {
            return false;
        }
        if (!complete) {
            appendRow<Pending>(this.frames.rows, new Operator(openField, first, start, false));
        }
        this.needOperand = !complete;
        return true;
    }

    // The scanner stands at the comma after a field.
    private following(this: mut<ExpressionParser>): boolean {
        return this.next() && (this.scanner.kind().same(tokenRBrace) || this.field());
    }

    private pattern(this: mut<ExpressionParser>): boolean {
        const pattern = patternLiteral(this.scanner, this.reports);
        if (pattern === null || !this.reports.admitNodes(chargeExpression, 1, this.scanner.span())) {
            return false;
        }
        this.events.leaf(pattern, this.scanner.span());
        this.needOperand = false;
        return this.next();
    }

    private template(this: mut<ExpressionParser>): boolean {
        const start = this.scanner.start();
        const depth = this.depth();
        if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
            return false;
        }
        const first = this.events.count();
        const piece = this.scanner.openTemplate(this.reports);
        if (piece === null) {
            return false;
        }
        if (!piece.open) {
            this.events.leaf(new TextLiteral(piece.text), this.scanner.range(start, this.scanner.end()));
            this.needOperand = false;
            return this.next();
        }
        appendRow<Pending>(this.frames.rows, new Operator(openTemplate, first, start, false));
        return this.piece(piece) && this.next();
    }

    // An empty text is no part.
    private piece(this: mut<ExpressionParser>, piece: TemplatePiece): boolean {
        if (piece.text === "") {
            return true;
        }
        if (!this.reports.admitNodes(chargeExpression, 1, piece.span)) {
            return false;
        }
        this.events.leaf(new TextLiteral(piece.text), piece.span);
        return true;
    }

    private extend(this: mut<ExpressionParser>, end: uint32, form: Operation | null): boolean {
        const depth = this.depth();
        if (!this.reports.enter(chargeExpression, depth, this.scanner.span())) {
            return false;
        }
        const left = this.events.at(end - 1);
        const first = end - left.width;
        const start = left.span.start();
        if (form === null) {
            appendRow<Pending>(this.frames.rows, new Question(first, start));
        } else {
            appendRow<Pending>(this.frames.rows, new Operator(form, first, start, false));
        }
        this.needOperand = true;
        return this.next();
    }

    private close(this: mut<ExpressionParser>, token: Terminal): boolean {
        const operator = popRow(this.frames.rows);
        if (is<Question>(operator)) {
            if (!token.same(tokenColon)) {
                return failure(this.scanner, this.reports, "Colon", "Expression");
            }
            const nested = this.underQuestion();
            appendRow<Pending>(this.frames.rows, new Operator(openConditional, operator.first, operator.start, nested));
            this.needOperand = true;
        } else {
            const template = matches(operator.form, openTemplate);
            const braces = template || matches(operator.form, openRecord) || matches(operator.form, openField);
            const closer = braces
                ? tokenRBrace
                : matches(operator.form, openIndex)
                  ? tokenRBracket
                  : (listEnd(operator.form) ?? tokenRParen);
            if (!token.same(closer)) {
                return failure(this.scanner, this.reports, tokenName(closer), "Expression");
            }
            if (template) {
                const piece = this.scanner.continueTemplate(operator.start, this.reports);
                if (piece === null || !this.piece(piece)) {
                    return false;
                }
                if (piece.open) {
                    appendRow<Pending>(this.frames.rows, operator);
                    this.needOperand = true;
                    return this.next();
                }
            }
            const data = expression(operator.form, new Children(this.events, operator.first));
            this.events.close(move(data), this.scanner.range(operator.start, this.scanner.end()), operator.first);
        }
        return this.next();
    }

    // Operators of equal precedence reduce before the next one. Long left spines stay flat.
    private reduce(this: mut<ExpressionParser>, frame: Operator): void {
        popRow(this.frames.rows);
        const finish = this.events.lastEnd();
        const data = expression(frame.form, new Children(this.events, frame.first));
        this.events.close(move(data), this.scanner.range(frame.start, finish), frame.first);
    }

    private comma(this: mut<ExpressionParser>, top: Operation, end: uint32): boolean {
        if (!matches(top, openArray) && is<Spread>(this.events.at(end - 1).data)) {
            return failure(this.scanner, this.reports, "RParen", "Arguments");
        }
        if (!this.next()) {
            return false;
        }
        this.needOperand = true;
        return true;
    }

    read(this: mut<ExpressionParser>, read: ReadExpression): boolean {
        let blockEnd = !this.needOperand;
        while (true) {
            if (this.needOperand) {
                if (!this.primary(read)) {
                    return false;
                }
                const head = this.needOperand && this.scanner.kind().same(tokenLBrace) ? this.open() : null;
                if (head !== null && is<ArrowHead>(head.form)) {
                    return true;
                }
                continue;
            }
            const token = this.scanner.infixKind();
            if (token.same(tokenArrow) || token.same(tokenOther)) {
                return unsupported(this.scanner, this.reports, "Expression");
            }
            if (!blockEnd && token.same(tokenDot)) {
                if (!selection(this.scanner, this.events, this.reports)) {
                    return false;
                }
                continue;
            }
            const end = this.events.count();
            const depth = this.depth();
            const applied =
                !blockEnd && token.same(tokenLess) && callAngles(this.scanner, this.events, depth, this.reports);
            if (this.reports.stopped()) {
                return false;
            }
            if (!blockEnd && (token.same(tokenLParen) || token.same(tokenLBracket) || applied)) {
                const types = applied ? new Child(this.events.at(end - 1).width + 1) : null;
                const operation: Operation = token.same(tokenLBracket) ? openIndex : new CallHead(types);
                if (!this.extend(end, operation)) {
                    return false;
                }
                continue;
            }
            const infix = blockEnd ? null : binary(token);
            const frame = this.open();
            if (frame !== null) {
                const top = frame.form;
                const store =
                    !blockEnd && infix === null && is<ArrowHead | UnaryOperator>(top) ? assignment(token) : null;
                if (store !== null && this.arrowBody()) {
                    if (!this.extend(end, store)) {
                        return false;
                    }
                    continue;
                }
                if (infix !== null && (mixedCoalescing(top, infix) || signedPower(top, infix))) {
                    return unsupported(this.scanner, this.reports, "Expression");
                }
                if (listEnd(top) !== null && token.same(tokenComma)) {
                    if (!this.comma(top, end)) {
                        return false;
                    }
                    blockEnd = false;
                    continue;
                }
                if (matches(top, openRecord) && token.same(tokenComma)) {
                    if (!this.following()) {
                        return false;
                    }
                    blockEnd = false;
                    continue;
                }
                if (endsPart(top, token) || (blockEnd ? priority(top) > 0 : reduces(top, infix, token))) {
                    this.reduce(frame);
                    continue;
                }
            }
            if (!blockEnd && (infix !== null || token.same(tokenQuestion))) {
                if (!this.extend(end, infix)) {
                    return false;
                }
                continue;
            }
            if (rowCount(this.frames.rows) === 0) {
                return true;
            }
            blockEnd = false;
            if (!this.close(token)) {
                return false;
            }
        }
    }
}

export function readExpression(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    frames: mut<Frames>,
    read: ReadExpression,
    reports: mut<Reports>,
): boolean {
    let parser = new ExpressionParser(scanner, events, frames, reports);
    return parser.read(read);
}
