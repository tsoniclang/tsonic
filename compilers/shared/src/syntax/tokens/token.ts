import { is, type ImplicitlyCopyable } from "../../platform/core.js";
import { tokenString, tokenWord, type Terminal } from "./terminals.js";

export class EscapedName implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}

export class QuotedString implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}

// A plain word or number keeps its spelling in the source. Only decoding adds data.
export type Token = Terminal | EscapedName | QuotedString;

export function terminal(token: Token): Terminal {
    if (is<EscapedName>(token)) {
        return tokenWord;
    }
    if (is<QuotedString>(token)) {
        return tokenString;
    }
    return token;
}
