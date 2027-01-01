import {
    issueSYN01,
    issueSYN02,
    issueSYN07,
    issueSYN08,
    issueSYN09,
    issueSYN10,
    issueSYN11,
    issueSYN13,
    issueSYN14,
} from "../../diagnostics/codes.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import {
    type Terminal,
    tokenAmp,
    tokenLBracket,
    tokenQuestion,
    tokenArrow,
    tokenBooleanType,
    tokenColon,
    tokenComma,
    tokenEnd,
    tokenError,
    tokenExport,
    tokenFloat,
    tokenFunction,
    tokenGreater,
    tokenInteger,
    tokenLBrace,
    tokenLParen,
    tokenLess,
    tokenPattern,
    tokenPipe,
    tokenRBrace,
    tokenSemicolon,
    tokenSlash,
    tokenSlashAssign,
    tokenTemplate,
    tokenVoid,
    tokenWord,
    tokenString,
} from "./terminals.js";
import { appendRow, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import {
    Error,
    is,
    move,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { unitLength } from "../../platform/strings.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type SourceText, unitWidth } from "../../platform/text.js";
import type { ModuleKey } from "../../source/project.js";
import { CursorMark, isLineBreak, type SourceCursor } from "../../source/cursor.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Span } from "../../source/span.js";
import { decimal, identifierPart, identifierStart } from "./characters.js";
import { escapedName, passedText, QuotedText, quotedText, UnknownEscape } from "./escapes.js";
import { floatingToken } from "./numbers.js";
import { DecodedToken, terminal, type Token } from "./token.js";
import { greaterOperator, lessOperator, punctuation } from "./punctuation.js";

export class Following {
    readonly terminal: Terminal;
    readonly lineBefore: boolean;

    constructor(terminal: Terminal, lineBefore: boolean) {
        this.terminal = terminal;
        this.lineBefore = lineBefore;
    }
}

export class TemplatePiece {
    readonly text: string;
    readonly span: Span;
    readonly open: boolean;

    constructor(text: owned<string>, span: Span, open: boolean) {
        this.text = text;
        this.span = span;
        this.open = open;
    }
}

const backquote: uint32 = 0x60;

export class Bookmark implements ImplicitlyCopyable {
    readonly cursor: CursorMark;
    readonly start: uint32;
    readonly lineBefore: boolean;
    readonly token: Token;
    readonly braces: uint32;

    constructor(cursor: CursorMark, start: uint32, lineBefore: boolean, token: Token, braces: uint32) {
        this.cursor = cursor;
        this.start = start;
        this.lineBefore = lineBefore;
        this.token = token;
        this.braces = braces;
    }
}

// A decoded export name used as one identifier in compiler-supplied source.
export function identifierText(name: SourceText): boolean {
    let offset: uint32 = 0;
    while (offset < name.length) {
        const scalar = name.scalarAt(offset);
        if (scalar === null || !(offset === 0 ? identifierStart(scalar) : identifierPart(scalar))) {
            return false;
        }
        offset += unitWidth(scalar);
    }
    return offset !== 0;
}

export class Lexeme implements ImplicitlyCopyable {
    readonly terminal: string;
    readonly span: Span;
    readonly lineBefore: boolean;
    constructor(terminal: owned<string>, span: Span, lineBefore: boolean) {
        this.terminal = terminal;
        this.span = span;
        this.lineBefore = lineBefore;
    }
}

export class Scanner {
    comments: List<Span> | null;
    lexemes: List<Lexeme> | null;
    private readonly key: ModuleKey;
    private readonly source: SourceText;
    private cursor: mut<SourceCursor>;
    private current: Token | null;
    private tokenStart: uint32;
    private breakBefore: boolean;
    private angleFloor: uint32;
    // How many templates the parser is inside of, and where the outermost one begins.
    private inside: uint32;
    private outermost: Bookmark | null;
    // Where the last pattern ends.
    private slash: uint32;
    // The braces that are open in front of the current token.
    braces: uint32;

    constructor(key: owned<ModuleKey>, source: owned<SourceText>, cursor: mut<SourceCursor>) {
        this.key = key;
        this.source = source;
        this.cursor = cursor;
        this.current = null;
        this.comments = null;
        this.lexemes = null;
        this.tokenStart = 0;
        this.breakBefore = false;
        this.angleFloor = 0;
        this.inside = 0;
        this.outermost = null;
        this.slash = 0;
        this.braces = 0;
    }

    private token(): borrow<Token, this> {
        if (this.current === null) {
            throw new Error("No current token");
        }
        return this.current;
    }

    kind(): borrow<Terminal, this> {
        return terminal(this.token());
    }
    start(): uint32 {
        return this.tokenStart;
    }
    end(): uint32 {
        return this.cursor.position();
    }
    lineBefore(): boolean {
        return this.breakBefore;
    }
    position(): uint32 {
        return this.cursor.position();
    }
    range(start: uint32, end: uint32): Span {
        return new Span(this.key, start, end);
    }
    span(): Span {
        return this.range(this.start(), this.end());
    }

    spelling(): string {
        return this.decodedName() ?? this.raw(this.span());
    }

    raw(span: Span): string {
        if (this.key.compare(span.key()) !== 0) {
            throw new Error("Foreign spelling");
        }
        const text = this.source.slice(span.start(), span.end());
        if (text === null) {
            throw new Error("Invalid token range");
        }
        return text;
    }

    decodedName(): string | null {
        const token = this.token();
        return is<DecodedToken>(token) && token.kind.same(tokenWord) ? token.text : null;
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
        const token = this.token();
        if (!is<DecodedToken>(token) || !token.kind.same(tokenString)) {
            throw new Error("Expected string literal");
        }
        return token.text;
    }

    infixKind(this: mut<Scanner>): Terminal {
        const initial = this.kind();
        if (initial.same(tokenLess)) {
            this.current = lessOperator(this.source, this.cursor);
        } else if (initial.same(tokenGreater)) {
            this.current = greaterOperator(this.source, this.cursor);
        }
        return this.kind();
    }

    preview(this: mut<Scanner>): boolean {
        if (this.readToken() === null) {
            return true;
        }
        this.current = tokenError;
        return false;
    }

    followingWord(this: mut<Scanner>): Following | null {
        const saved = this.bookmark();
        const following = this.preview() ? new Following(this.kind(), this.lineBefore()) : null;
        this.restore(saved);
        return move(following);
    }

    bookmark(): Bookmark {
        return new Bookmark(this.cursor.mark(), this.tokenStart, this.breakBefore, this.token(), this.braces);
    }

    restore(this: mut<Scanner>, saved: Bookmark): void {
        if (this.lexemes !== null) {
            // The bookmark still owns its current token. Its final kind may change in context.
            while (rowCount(this.lexemes) !== 0) {
                const last = rowCount(this.lexemes) - 1;
                if (rowAt(this.lexemes, last).span.start() < saved.start) {
                    break;
                }
                popRow(this.lexemes);
            }
        }
        while (this.comments !== null && rowCount(this.comments) !== 0) {
            const last = rowCount(this.comments) - 1;
            if (rowAt(this.comments, last).start() < saved.start) {
                break;
            }
            popRow(this.comments);
        }
        this.cursor.restore(saved.cursor);
        this.current = saved.token;
        this.tokenStart = saved.start;
        this.breakBefore = saved.lineBefore;
        this.braces = saved.braces;
    }

    private record(this: mut<Scanner>, terminal: string, before: boolean): void {
        if (this.lexemes !== null) {
            const token = new Lexeme(terminal, this.span(), before);
            appendRow(this.lexemes, token);
        }
    }

    finishTokens(this: mut<Scanner>): void {
        if (this.lexemes !== null && this.current !== null) {
            const kind = this.kind().diagnosticName();
            const before = this.breakBefore;
            this.record(kind, before);
        }
    }

    // Counts the current token when the scanner goes on from it.
    private leave(this: mut<Scanner>): void {
        if (this.current === null) {
            return;
        }
        if (this.lexemes !== null) {
            const before = this.breakBefore;
            const name = this.kind().diagnosticName();
            this.record(name, before);
        }
        const kind = this.kind();
        if (kind.same(tokenLBrace)) {
            this.braces += 1;
        } else if (kind.same(tokenRBrace) && this.braces !== 0) {
            this.braces -= 1;
        }
    }

    beginCallAngles(this: mut<Scanner>): boolean {
        if (!this.kind().same(tokenLess) || this.start() < this.angleFloor) {
            return false;
        }
        const saved = this.bookmark();
        let opens = new Uint32Vector(this.source.length);
        let maps: uint32 = 0;
        let typeStart = false;
        while (true) {
            const kind = this.kind();
            if (kind.same(tokenLess)) {
                opens.append(this.start());
            }
            // No type goes on with a slash or a backquote.
            if (
                kind.same(tokenEnd) ||
                kind.same(tokenSlash) ||
                kind.same(tokenSlashAssign) ||
                kind.same(tokenTemplate) ||
                (kind.same(tokenLBrace) && !typeStart) ||
                (maps === 0 && (kind.same(tokenSemicolon) || kind.same(tokenRBrace)))
            ) {
                this.angleFloor = this.start();
                break;
            }
            if (kind.same(tokenLBrace)) {
                maps += 1;
            }
            if (kind.same(tokenRBrace)) {
                maps -= 1;
            }
            typeStart =
                kind.same(tokenLess) ||
                kind.same(tokenLBracket) ||
                kind.same(tokenAmp) ||
                kind.same(tokenQuestion) ||
                (kind.same(tokenWord) && this.wordIs("extends")) ||
                kind.same(tokenComma) ||
                kind.same(tokenColon) ||
                kind.same(tokenLParen) ||
                kind.same(tokenArrow) ||
                kind.same(tokenPipe);
            const closes = kind.same(tokenGreater);
            if (this.readToken() !== null) {
                this.angleFloor = this.end();
                break;
            }
            if (closes) {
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
        this.restore(saved);
        if (this.start() !== this.angleFloor) {
            return false;
        }
        this.angleFloor = this.end();
        return true;
    }

    scan(this: mut<Scanner>, reports: mut<Reports>): boolean {
        if (reports.stopped()) {
            return false;
        }
        const failure = this.readToken();
        if (failure === null) {
            return true;
        }
        if (is<UnknownEscape>(failure)) {
            if (!reports.lexical(issueSYN11, this.range(failure.start, failure.end))) {
                return false;
            }
        } else if (!reports.lexical(failure, this.span())) {
            return false;
        }
        this.current = tokenError;
        return true;
    }

    private readToken(this: mut<Scanner>): DiagnosticCode | UnknownEscape | null {
        if (this.current !== null && this.kind().same(tokenEnd)) {
            return null;
        }
        this.leave();
        this.breakBefore = false;
        while (true) {
            this.tokenStart = this.cursor.position();
            const scalar = this.cursor.read();
            if (scalar === null) {
                this.current = tokenEnd;
                return null;
            }
            if (isLineBreak(scalar)) {
                this.breakBefore = true;
                continue;
            }
            if (this.isTrivia(scalar)) {
                continue;
            }
            if (scalar === 0x2f) {
                const next = this.peek();
                if (next !== null && next === 0x2f) {
                    this.restOfLine();
                    if (this.comments !== null) {
                        const comment = this.span();
                        appendRow(this.comments, comment);
                    }
                    if (this.lexemes !== null) {
                        const before = this.breakBefore;
                        this.record("LineComment", before);
                    }
                    continue;
                }
                if (next !== null && next === 0x2a) {
                    const before = this.breakBefore;
                    this.cursor.read();
                    if (!this.blockComment()) {
                        return issueSYN01;
                    }
                    if (this.comments !== null) {
                        const comment = this.span();
                        appendRow(this.comments, comment);
                    }
                    if (this.lexemes !== null) {
                        this.record("BlockComment", before);
                    }
                    continue;
                }
            }
            return this.readSignificant(scalar);
        }
    }

    private readSignificant(this: mut<Scanner>, scalar: uint32): DiagnosticCode | UnknownEscape | null {
        if (scalar === 0) {
            return issueSYN02;
        }
        if (scalar === 0x27 || scalar === 0x22) {
            const quoted = quotedText(this.source, this.cursor, scalar);
            if (quoted === null) {
                return issueSYN09;
            }
            if (is<UnknownEscape>(quoted)) {
                return quoted;
            }
            if (quoted.value === null) {
                return issueSYN10;
            }
            this.current = DecodedToken.quoted(quoted.value);
        } else if (scalar === backquote) {
            this.current = tokenTemplate;
        } else if (decimal(scalar) || (scalar === 0x2e && decimal(this.peek()))) {
            const floating = floatingToken(this.source, this.cursor, scalar);
            if (floating === null) {
                return issueSYN08;
            }
            this.current = floating ? tokenFloat : tokenInteger;
        } else if (scalar === 0x5c || identifierStart(scalar)) {
            const failure = this.readIdentifier(scalar);
            if (failure !== null) {
                return failure;
            }
            if (this.wordIs("undefined")) {
                return issueSYN14;
            }
        } else {
            this.current = punctuation(this.source, this.cursor, scalar);
        }
        return null;
    }

    // The text up to the first expression, or all of it. The backquote is the current token.
    openTemplate(this: mut<Scanner>, reports: mut<Reports>): TemplatePiece | null {
        if (this.inside === 0) {
            this.outermost = this.bookmark();
        }
        this.inside += 1;
        const start = this.tokenStart;
        return this.piece(start, reports);
    }

    // The text behind an expression of the template that begins at `start`. The closing brace is the current token.
    continueTemplate(this: mut<Scanner>, start: uint32, reports: mut<Reports>): TemplatePiece | null {
        return this.piece(start, reports);
    }

    private piece(this: mut<Scanner>, start: uint32, reports: mut<Reports>): TemplatePiece | null {
        const begin = this.cursor.position();
        const quoted = quotedText(this.source, this.cursor, backquote);
        const text = is<QuotedText>(quoted) ? quoted.value : null;
        if (!is<QuotedText>(quoted) || text === null) {
            this.current = tokenError;
            if (is<UnknownEscape>(quoted)) {
                reports.lexical(issueSYN11, this.range(quoted.start, quoted.end));
            } else {
                reports.lexical(quoted === null ? issueSYN09 : issueSYN10, this.range(start, this.end()));
            }
            return null;
        }
        if (quoted.open) {
            this.braces += 1;
        } else {
            this.inside -= 1;
        }
        return new TemplatePiece(text, this.range(begin, this.cursor.position()), quoted.open);
    }

    // After a mistake inside of a template the parser goes back to its beginning.
    leaveTemplates(this: mut<Scanner>): void {
        const outermost = this.outermost;
        if (this.inside === 0 || outermost === null) {
            return;
        }
        this.inside = 0;
        this.restore(outermost);
    }

    // Goes to the end of a piece of a template. Whether an expression follows.
    passPiece(this: mut<Scanner>): boolean {
        this.leave();
        this.current = tokenTemplate;
        const open = passedText(this.source, this.cursor);
        if (open) {
            this.braces += 1;
        }
        return open;
    }

    // The text between the slashes. The first one is in the current token, and the flags are read too.
    pattern(this: mut<Scanner>, reports: mut<Reports>): Span | null {
        if (!this.passPattern()) {
            reports.lexical(issueSYN13, this.range(this.tokenStart, this.tokenStart + 1));
            this.current = tokenError;
            // As with a text, the way on begins on the next line.
            this.restOfLine();
            return null;
        }
        return this.range(this.tokenStart + 1, this.slash);
    }

    // Goes behind the flags, or nowhere if the pattern has no end on its line.
    passPattern(this: mut<Scanner>): boolean {
        const saved = this.bookmark();
        // The token is `/` or `/=`.
        const mark = saved.cursor;
        const extra = mark.units - this.tokenStart - 1;
        this.cursor.restore(new CursorMark(mark.units - extra, mark.bytes - extra, mark.lines));
        if (!this.patternEnd()) {
            this.restore(saved);
            return false;
        }
        this.current = tokenPattern;
        let following = this.peek();
        while (following !== null && identifierPart(following)) {
            this.cursor.read();
            following = this.peek();
        }
        return true;
    }

    private patternEnd(this: mut<Scanner>): boolean {
        let set = false;
        while (true) {
            const end = this.cursor.position();
            let scalar = this.cursor.read();
            const escaped = scalar !== null && scalar === 0x5c;
            if (escaped) {
                scalar = this.cursor.read();
            }
            if (scalar === null || isLineBreak(scalar)) {
                return false;
            }
            if (escaped) {
                continue;
            }
            if (scalar === 0x2f && !set) {
                this.slash = end;
                return true;
            }
            if (scalar === 0x5b) {
                set = true;
            }
            if (scalar === 0x5d) {
                set = false;
            }
        }
    }

    private readIdentifier(this: mut<Scanner>, initial: uint32): DiagnosticCode | null {
        if (initial !== 0x5c) {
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
        const text = escapedName(this.source, this.cursor, this.tokenStart);
        if (text === null) {
            return issueSYN07;
        }
        this.current = DecodedToken.word(text);
        return null;
    }

    private restOfLine(this: mut<Scanner>): void {
        let following = this.peek();
        while (following !== null && !isLineBreak(following)) {
            this.cursor.read();
            following = this.peek();
        }
    }

    private peek(): uint32 | null {
        return this.source.scalarAt(this.cursor.position());
    }

    private blockComment(this: mut<Scanner>): boolean {
        while (true) {
            const scalar = this.cursor.read();
            if (scalar === null) {
                return false;
            }
            if (scalar === 0x2a && this.source.hasScalar(this.cursor.position(), 0x2f)) {
                this.cursor.read();
                return true;
            }
            if (isLineBreak(scalar)) {
                this.breakBefore = true;
            }
        }
    }

    private word(): Terminal {
        if (this.source.matches(this.tokenStart, this.end(), "export")) {
            return tokenExport;
        }
        if (this.source.matches(this.tokenStart, this.end(), "function")) {
            return tokenFunction;
        }
        if (this.source.matches(this.tokenStart, this.end(), "void")) {
            return tokenVoid;
        }
        if (this.source.matches(this.tokenStart, this.end(), "boolean")) {
            return tokenBooleanType;
        }
        return tokenWord;
    }

    private isTrivia(scalar: uint32): boolean {
        return (
            scalar === 0x09 ||
            scalar === 0x0b ||
            scalar === 0x0c ||
            scalar === 0x20 ||
            scalar === 0x00a0 ||
            scalar === 0x1680 ||
            (scalar >= 0x2000 && scalar <= 0x200a) ||
            scalar === 0x202f ||
            scalar === 0x205f ||
            scalar === 0x3000 ||
            scalar === 0xfeff
        );
    }
}
