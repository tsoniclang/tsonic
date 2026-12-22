import { type Token, tokenArrow, tokenBooleanType, tokenColon, tokenComma, tokenEnd, tokenError, tokenExport,
    tokenFloat, tokenFunction, tokenGreater, tokenInteger, tokenLBrace, tokenLBracket, tokenLParen,
    tokenLess, tokenPipe, tokenQuestion, tokenRBrace, tokenRBracket, tokenRParen, tokenSemicolon, tokenString,
    tokenVoid, tokenWord } from "../model/token.js";
import { Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { unitLength } from "../platform/strings.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { SourceText } from "../platform/text.js";
import type { ModuleKey, UnitSource } from "../model/project.js";
import { SourceCursor } from "../model/source.js";
import type { Reports } from "../model/issues.js";
import type { LexicalCode } from "../model/limits.js";
import { Span } from "../model/span.js";
import { decimal, identifierPart, identifierStart } from "./characters.js";
import { escapedName, quotedText } from "./escapes.js";
import { floatingToken } from "./numbers.js";
import { angleOperator, punctuation } from "./punctuation.js";

class LexicalFailure implements ImplicitlyCopyable {
    private readonly index: uint32;

    constructor(index: uint32) {
        if (index > 5) throw new Error("Invalid lexical failure");
        this.index = index;
    }

    code(): LexicalCode {
        if (this.index === 0) return "SYN01";
        if (this.index === 1) return "SYN02";
        if (this.index === 2) return "SYN07";
        if (this.index === 3) return "SYN08";
        if (this.index === 4) return "SYN09";
        return "SYN10";
    }
}

const unterminatedComment = new LexicalFailure(0);
const nullCharacter = new LexicalFailure(1);
const invalidIdentifier = new LexicalFailure(2);
const invalidNumber = new LexicalFailure(3);
const unterminatedString = new LexicalFailure(4);
const invalidString = new LexicalFailure(5);

class ArrowHead implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 3) throw new Error("Unknown arrow head");
        this.code = code;
    }

    open(): boolean { return this.code === 0; }
    single(): boolean { return this.code === 1; }
    inputs(): boolean { return this.code === 2; }
    beforeBody(): boolean { return this.code === 3; }
}

const openHead = new ArrowHead(0);
const singleHead = new ArrowHead(1);
const inputHead = new ArrowHead(2);
const otherHead = new ArrowHead(3);

export class Scanner {
    private readonly key: ModuleKey;
    private readonly source: SourceText;
    private cursor: SourceCursor;
    private current: Token | null;
    private decoded: string | null;
    private tokenStart: uint32;
    private breakBefore: boolean;
    private angleFloor: uint32;
    private angleStart: uint32;
    private angleBreak: boolean;

    constructor(unit: UnitSource) {
        this.key = unit.key();
        this.source = unit.text();
        this.cursor = new SourceCursor(this.source);
        this.current = null;
        this.decoded = null;
        this.tokenStart = 0;
        this.breakBefore = false;
        this.angleFloor = 0;
        this.angleStart = 0;
        this.angleBreak = false;
    }

    kind(): Token {
        if (this.current === null) throw new Error("No current token");
        return this.current;
    }

    start(): uint32 { return this.tokenStart; }
    end(): uint32 { return this.cursor.position(); }
    lineBefore(): boolean { return this.breakBefore; }
    position(): uint32 { return this.cursor.position(); }
    range(start: uint32, end: uint32): Span { return new Span(this.key, start, end); }
    span(): Span { return this.range(this.start(), this.end()); }

    spelling(): string {
        return this.decodedName() ?? this.raw(this.span());
    }

    raw(span: Span): string {
        if (this.key.compare(span.key()) !== 0) throw new Error("Foreign spelling");
        const text = this.source.slice(span.start(), span.end());
        if (text === null) throw new Error("Invalid token range");
        return text;
    }

    decodedName(): string | null {
        return this.kind().same(tokenWord) ? this.decoded : null;
    }

    wordLength(): uint32 {
        const decoded = this.decodedName();
        return decoded === null ? this.end() - this.start() : unitLength(decoded);
    }

    wordIs(word: string): boolean {
        const decoded = this.decodedName();
        return decoded === null ? this.source.matches(this.start(), this.end(), word) : decoded === word;
    }

    stringValue(): string {
        if (!this.kind().same(tokenString)) throw new Error("Expected string literal");
        const value = this.decoded;
        if (value === null) throw new Error("Expected string literal");
        return value;
    }

    infixKind(this: mut<Scanner>): Token {
        const initial = this.kind();
        if (!initial.same(tokenLess) && !initial.same(tokenGreater)) return initial;
        this.current = angleOperator(this.source, this.cursor, initial.same(tokenLess));
        return this.current;
    }

    followingWord(this: mut<Scanner>, allowLineBreak: boolean): Token | null {
        if (!this.kind().same(tokenWord) || this.decoded !== null) throw new Error("Expected plain word");
        const start = this.tokenStart;
        const line = this.breakBefore;
        this.cursor.mark();
        const following: Token | null = this.readToken() === null && (allowLineBreak || !this.lineBefore()) ? this.kind() : null;
        this.cursor.settle(false);
        this.current = tokenWord;
        this.decoded = null;
        this.tokenStart = start;
        this.breakBefore = line;
        return following;
    }

    beginsArrow(this: mut<Scanner>, consequent: boolean): boolean {
        if (!this.kind().same(tokenLParen)) throw new Error("Expected opening parenthesis");
        const start = this.tokenStart;
        const line = this.breakBefore;
        this.cursor.mark();
        const arrow = this.parameterHead(consequent);
        this.cursor.settle(false);
        this.current = tokenLParen;
        this.decoded = null;
        this.tokenStart = start;
        this.breakBefore = line;
        return arrow;
    }

    private parameterHead(this: mut<Scanner>, consequent: boolean): boolean {
        if (this.readToken() !== null) return false;
        if (this.kind().same(tokenRParen)) return true;
        while (!this.kind().same(tokenRParen)) {
            if (!this.kind().same(tokenWord) && !this.kind().same(tokenBooleanType)) return false;
            if (this.readToken() !== null) return false;
            if (this.kind().same(tokenColon)) return true;
            if (!this.kind().same(tokenComma)) break;
            if (this.readToken() !== null) return false;
        }
        if (!this.kind().same(tokenRParen) || this.readToken() !== null) return false;
        if (this.kind().same(tokenArrow)) return !this.lineBefore();
        return this.kind().same(tokenColon) && (!consequent || this.returnBeforeAlternative());
    }

    private returnBeforeAlternative(this: mut<Scanner>): boolean {
        let depth: uint32 = 0;
        let angles: uint32 = 0;
        let comma = false;
        let questions: uint32 = 0;
        let body = false;
        let head = otherHead;
        while (this.readToken() === null) {
            const kind = this.kind();
            if (kind.same(tokenEnd)) return false;
            if (depth === 1 && head.open()) {
                if (kind.same(tokenRParen)) head = inputHead;
                else head = kind.same(tokenBooleanType) || (kind.same(tokenWord) && !this.wordIs("null")) ? singleHead : otherHead;
            } else if (depth === 1 && head.single() && !kind.same(tokenRParen)) {
                head = kind.same(tokenColon) || kind.same(tokenComma) ? inputHead : otherHead;
            }
            if (kind.same(tokenLParen) || kind.same(tokenLBracket) || kind.same(tokenLBrace)) {
                if (depth === 0) head = kind.same(tokenLParen) ? openHead : otherHead;
                depth += 1;
            } else if (kind.same(tokenRParen) || kind.same(tokenRBracket) || kind.same(tokenRBrace)) {
                if (depth === 0) return false;
                depth -= 1;
            } else if (depth === 0) {
                if (kind.same(tokenSemicolon) || (kind.same(tokenComma) && angles === 0)) return false;
                if (kind.same(tokenComma)) comma = true;
                if (kind.same(tokenColon) && (comma || (!body && head.inputs()))) return false;
                if (!body && kind.same(tokenQuestion)) return false;
                if (kind.same(tokenLess)) angles += 1;
                if (kind.same(tokenGreater) && angles !== 0) {
                    angles -= 1;
                    if (angles === 0) comma = false;
                }
                if (kind.same(tokenArrow) && head.beforeBody() && angles === 0) body = true;
                if (kind.same(tokenQuestion)) questions += 1;
                if (kind.same(tokenColon) && !head.inputs()) {
                    if (questions === 0) return body;
                    questions -= 1;
                }
                head = otherHead;
            }
        }
        return false;
    }

    private markAngle(this: mut<Scanner>): void {
        this.angleStart = this.start();
        this.angleBreak = this.lineBefore();
        this.cursor.mark();
    }

    settleAngle(this: mut<Scanner>, commit: boolean): void {
        this.cursor.settle(commit);
        if (!commit) {
            this.current = tokenLess;
            this.tokenStart = this.angleStart;
            this.breakBefore = this.angleBreak;
            this.decoded = null;
        }
    }

    beginCallAngles(this: mut<Scanner>): boolean {
        if (!this.kind().same(tokenLess) || this.start() < this.angleFloor) return false;
        this.markAngle();
        let opens = new Uint32Vector(this.source.length);
        let maps: uint32 = 0;
        let typeStart = false;
        while (true) {
            const kind = this.kind();
            if (kind.same(tokenLess)) opens.append(this.start());
            if (kind.same(tokenEnd) || (kind.same(tokenLBrace) && !typeStart)
                || (maps === 0 && (kind.same(tokenSemicolon) || kind.same(tokenRBrace)))) {
                this.angleFloor = this.start();
                break;
            }
            if (kind.same(tokenLBrace)) maps += 1;
            if (kind.same(tokenRBrace)) maps -= 1;
            typeStart = kind.same(tokenLess) || kind.same(tokenComma) || kind.same(tokenColon)
                || kind.same(tokenLParen) || kind.same(tokenArrow) || kind.same(tokenPipe);
            if (this.readToken() !== null) {
                this.angleFloor = this.end();
                break;
            }
            if (kind.same(tokenGreater)) {
                const open = opens.pop();
                if (this.kind().same(tokenLParen)) {
                    this.angleFloor = open;
                    break;
                }
                if (opens.count() === 0) {
                    this.angleFloor = this.start();
                    break;
                }
            }
        }
        this.settleAngle(false);
        if (this.start() !== this.angleFloor) return false;
        this.angleFloor = this.end();
        this.markAngle();
        return true;
    }

    scan(this: mut<Scanner>, reports: mut<Reports>): boolean {
        if (reports.stopped()) return false;
        const failure = this.readToken();
        if (failure === null) return true;
        if (!reports.lexical(failure.code(), this.range(this.tokenStart, this.end()))) return false;
        this.current = tokenError;
        return true;
    }

    private readToken(this: mut<Scanner>): LexicalFailure | null {
        if (this.current !== null && this.current.same(tokenEnd)) return null;
        this.decoded = null;
        this.breakBefore = false;
        while (true) {
            this.tokenStart = this.cursor.position();
            const scalar = this.cursor.read();
            if (scalar === null) {
                this.current = tokenEnd;
            } else if (this.isLineBreak(scalar)) {
                this.breakBefore = true;
                continue;
            } else if (this.isTrivia(scalar)) {
                continue;
            } else if (scalar === 0x2f) {
                const next = this.peek();
                if (next !== null && next === 0x2f) {
                    this.cursor.read();
                    let following = this.peek();
                    while (following !== null && !this.isLineBreak(following)) {
                        this.cursor.read();
                        following = this.peek();
                    }
                    continue;
                }
                if (next !== null && next === 0x2a) {
                    this.cursor.read();
                    if (this.blockComment()) continue;
                    return unterminatedComment;
                }
                this.current = punctuation(this.source, this.cursor, scalar);
            } else if (scalar === 0) {
                return nullCharacter;
            } else if (scalar === 0x27 || scalar === 0x22) {
                const quoted = quotedText(this.source, this.cursor, scalar);
                if (quoted === null) return unterminatedString;
                if (quoted.value === null) return invalidString;
                this.decoded = quoted.value;
                this.current = tokenString;
            } else if (decimal(scalar) || (scalar === 0x2e && decimal(this.peek()))) {
                const floating = floatingToken(this.source, this.cursor, scalar);
                if (floating === null) return invalidNumber;
                this.current = floating ? tokenFloat : tokenInteger;
            } else if (scalar === 0x5c || identifierStart(scalar)) {
                if (scalar !== 0x5c) {
                    let following = this.peek();
                    while (following !== null && identifierPart(following)) {
                        this.cursor.read();
                        following = this.peek();
                    }
                    if (following === null || following !== 0x5c) {
                        this.current = this.word();
                        return null;
                    }
                    this.cursor.read();
                }
                this.decoded = escapedName(this.source, this.cursor, this.tokenStart);
                if (this.decoded === null) return invalidIdentifier;
                this.current = tokenWord;
            } else {
                this.current = punctuation(this.source, this.cursor, scalar);
            }
            return null;
        }
    }

    private peek(): uint32 | null {
        return this.source.scalarAt(this.cursor.position());
    }

    private blockComment(this: mut<Scanner>): boolean {
        while (true) {
            const scalar = this.cursor.read();
            if (scalar === null) return false;
            if (scalar === 0x2a && this.source.hasScalar(this.cursor.position(), 0x2f)) {
                this.cursor.read();
                return true;
            }
            if (this.isLineBreak(scalar)) this.breakBefore = true;
        }
    }

    private word(): Token {
        if (this.source.matches(this.tokenStart, this.end(), "export")) return tokenExport;
        if (this.source.matches(this.tokenStart, this.end(), "function")) return tokenFunction;
        if (this.source.matches(this.tokenStart, this.end(), "void")) return tokenVoid;
        if (this.source.matches(this.tokenStart, this.end(), "boolean")) return tokenBooleanType;
        return tokenWord;
    }

    finish(this: owned<Scanner>): SourceCursor {
        while (this.cursor.read() !== null) continue;
        return this.cursor;
    }

    private isTrivia(scalar: uint32): boolean {
        return scalar === 0x09 || scalar === 0x0b || scalar === 0x0c || scalar === 0x20
            || scalar === 0x00a0 || scalar === 0x1680
            || (scalar >= 0x2000 && scalar <= 0x200a)
            || scalar === 0x202f || scalar === 0x205f || scalar === 0x3000 || scalar === 0xfeff;
    }

    private isLineBreak(scalar: uint32): boolean {
        return scalar === 0x0a || scalar === 0x0d || scalar === 0x2028 || scalar === 0x2029;
    }
}
