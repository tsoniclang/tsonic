/** [lld]
 * Data and work: `Scanner` with current token, its start and end, trivia line break, the number of open braces and
 *   restorable cursor
 * When testing a call angle, a record can begin after an entry opening, an intersection sign,
 * extends or a question mark. The parser validates the interior of each trial.
 * Excludes: grammar recovery
 */

import type { List } from "../../platform/list.js";
import { design } from "../../design.js";
import { type Terminal } from "./terminals.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type SourceText } from "../../platform/text.js";
import type { ModuleKey } from "../../source/project.js";
import { CursorMark, type SourceCursor } from "../../source/cursor.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Span } from "../../source/span.js";
import { terminal, type Token } from "./token.js";

export class Following {
    readonly terminal: Terminal;
    readonly lineBefore: boolean;

    constructor(terminal: Terminal, lineBefore: boolean) {
        design();
    }
}

export class TemplatePiece {
    readonly text: string;
    readonly span: Span;
    readonly open: boolean;

    constructor(text: owned<string>, span: Span, open: boolean) {
        design();
    }
}

export class Bookmark implements ImplicitlyCopyable {
    readonly cursor: CursorMark;
    readonly start: uint32;
    readonly lineBefore: boolean;
    readonly token: Token;
    readonly braces: uint32;

    constructor(cursor: CursorMark, start: uint32, lineBefore: boolean, token: Token, braces: uint32) {
        design();
    }
}

export function identifierText(name: SourceText): boolean {
    design();
}

export class Lexeme implements ImplicitlyCopyable {
    readonly terminal: string;
    readonly span: Span;
    readonly lineBefore: boolean;
    constructor(terminal: owned<string>, span: Span, lineBefore: boolean) {
        design();
    }
}

export class Scanner {
    /** [lld] Record completed comments in source order even outside inspection.
     * Discard speculative spans on restore before reading the same input again.
     */
    comments: List<Span> | null;
    lexemes: List<Lexeme> | null;
    finishTokens(this: mut<Scanner>): void {
        design();
    }
    braces: uint32;

    constructor(key: owned<ModuleKey>, source: owned<SourceText>, cursor: mut<SourceCursor>) {
        design();
    }

    /** [lld]
     * Lend the current terminal for observation. Keep an owned snapshot for
     * bookmarks, lookahead results and any use that survives a scanner change.
     */
    kind(): borrow<Terminal, this> {
        design();
    }
    start(): uint32 {
        design();
    }
    end(): uint32 {
        design();
    }
    lineBefore(): boolean {
        design();
    }
    position(): uint32 {
        design();
    }
    range(start: uint32, end: uint32): Span {
        design();
    }
    span(): Span {
        design();
    }

    spelling(): string {
        design();
    }

    raw(span: Span): string {
        design();
    }

    decodedName(): string | null {
        design();
    }

    wordLength(): uint32 {
        design();
    }

    wordIs(word: string): boolean {
        design();
    }

    stringValue(): string {
        design();
    }

    infixKind(this: mut<Scanner>): Terminal {
        design();
    }

    preview(this: mut<Scanner>): boolean {
        design();
    }

    followingWord(this: mut<Scanner>): Following | null {
        design();
    }

    bookmark(): Bookmark {
        design();
    }

    restore(this: mut<Scanner>, saved: Bookmark): void {
        design();
    }

    beginCallAngles(this: mut<Scanner>): boolean {
        design();
    }

    scan(this: mut<Scanner>, reports: mut<Reports>): boolean {
        design();
    }

    openTemplate(this: mut<Scanner>, reports: mut<Reports>): TemplatePiece | null {
        design();
    }

    continueTemplate(this: mut<Scanner>, start: uint32, reports: mut<Reports>): TemplatePiece | null {
        design();
    }

    leaveTemplates(this: mut<Scanner>): void {
        design();
    }

    passPiece(this: mut<Scanner>): boolean {
        design();
    }

    pattern(this: mut<Scanner>, reports: mut<Reports>): Span | null {
        design();
    }

    passPattern(this: mut<Scanner>): boolean {
        design();
    }
}
