import type { mut, uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { SourceCursor } from "../model/source.js";
import type { TokenKind } from "../model/token.js";
import type { Reports } from "../model/issues.js";
import { Span } from "../model/span.js";

export class Scanner {
    private readonly source: SourceText;
    private cursor: SourceCursor;
    private current: TokenKind | null = null;
    private tokenStart: uint32 = 0;
    private breakBefore = false;

    constructor(source: SourceText) {
        this.source = source;
        this.cursor = new SourceCursor(source);
    }

    kind(): TokenKind {
        if (this.current === null) throw new Error("No current token");
        return this.current;
    }

    start(): uint32 { return this.tokenStart; }
    end(): uint32 { return this.cursor.position(); }
    lineBefore(): boolean { return this.breakBefore; }
    position(): uint32 { return this.cursor.position(); }

    scan(this: mut<Scanner>, reports: mut<Reports>): boolean {
        if (reports.stopped()) return false;
        if (this.current === "End") return true;
        this.breakBefore = false;
        while (true) {
            this.tokenStart = this.cursor.position();
            const scalar = this.cursor.read();
            if (scalar === null) {
                this.current = "End";
            } else if (this.isLineBreak(scalar)) {
                this.breakBefore = true;
                continue;
            } else if (this.isTrivia(scalar)) {
                continue;
            } else if (scalar === 0x2f) {
                const next = this.peek();
                if (next === 0x2f) {
                    this.cursor.read();
                    let following = this.peek();
                    while (following !== null && !this.isLineBreak(following)) {
                        this.cursor.read();
                        following = this.peek();
                    }
                    continue;
                }
                if (next === 0x2a) {
                    this.cursor.read();
                    if (this.blockComment()) continue;
                    return this.error(reports, "SYN01");
                }
                this.current = "Other";
            } else if (scalar === 0) {
                return this.error(reports, "SYN02");
            } else if (this.isWordStart(scalar)) {
                this.current = this.word();
            } else {
                this.current = this.delimiterKind(scalar);
            }
            return true;
        }
    }

    private peek(): uint32 | null {
        return this.source.scalarAt(this.cursor.position());
    }

    private blockComment(this: mut<Scanner>): boolean {
        while (true) {
            const scalar = this.cursor.read();
            if (scalar === null) return false;
            if (scalar === 0x2a && this.peek() === 0x2f) {
                this.cursor.read();
                return true;
            }
            if (this.isLineBreak(scalar)) this.breakBefore = true;
        }
    }

    private error(this: mut<Scanner>, reports: mut<Reports>, code: "SYN01" | "SYN02"): boolean {
        if (!reports.lexical(code, new Span(this.tokenStart, this.end()))) return false;
        this.current = "Error";
        return true;
    }

    private word(this: mut<Scanner>): TokenKind {
        let following = this.peek();
        while (following !== null && this.isWordPart(following)) {
            this.cursor.read();
            following = this.peek();
        }
        if (this.source.matches(this.tokenStart, this.end(), "export")) return "Export";
        if (this.source.matches(this.tokenStart, this.end(), "function")) return "Function";
        if (this.source.matches(this.tokenStart, this.end(), "void")) return "Void";
        if (this.source.matches(this.tokenStart, this.end(), "boolean")) return "BooleanType";
        return "Word";
    }

    finish(this: mut<Scanner>): SourceCursor {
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

    private isWordStart(scalar: uint32): boolean {
        return (scalar >= 0x41 && scalar <= 0x5a)
            || (scalar >= 0x61 && scalar <= 0x7a)
            || scalar === 0x5f || scalar === 0x24;
    }

    private isWordPart(scalar: uint32): boolean {
        return this.isWordStart(scalar) || (scalar >= 0x30 && scalar <= 0x39);
    }

    private delimiterKind(scalar: uint32): TokenKind {
        switch (scalar) {
            case 0x28:
                return "LParen";
            case 0x29:
                return "RParen";
            case 0x3a:
                return "Colon";
            case 0x7b:
                return "LBrace";
            case 0x7d:
                return "RBrace";
            case 0x3b:
                return "Semicolon";
            default:
                return "Other";
        }
    }
}
