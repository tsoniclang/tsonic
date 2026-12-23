import { is, type ImplicitlyCopyable } from "../platform/core.js";
import type { CursorMark } from "../source/cursor.js";
import { tokenString, tokenTemplate, tokenWord, type Terminal } from "./terminals.js";

export class EscapedName implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) { this.text = text; }
}

export class QuotedString implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) { this.text = text; }
}

// A whole template. The parser goes back behind the first backquote to read it.
export class WholeTemplate implements ImplicitlyCopyable {
    readonly inside: CursorMark;
    readonly behind: CursorMark;

    constructor(inside: CursorMark, behind: CursorMark) {
        this.inside = inside;
        this.behind = behind;
    }
}

// A plain word or number keeps its spelling in the source. Only decoding adds data.
export type Token = Terminal | EscapedName | QuotedString | WholeTemplate;

export function terminal(token: Token): Terminal {
    if (is<EscapedName>(token)) return tokenWord;
    if (is<QuotedString>(token)) return tokenString;
    if (is<WholeTemplate>(token)) return tokenTemplate;
    return token;
}
