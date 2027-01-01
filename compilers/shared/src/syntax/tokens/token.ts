import { type owned, is, type borrow, type ImplicitlyCopyable } from "../../platform/core.js";
import { tokenString, tokenWord, type Terminal } from "./terminals.js";

export class DecodedToken implements ImplicitlyCopyable {
    readonly kind: Terminal;
    readonly text: string;

    private constructor(kind: Terminal, text: owned<string>) {
        this.kind = kind;
        this.text = text;
    }

    static word(text: string): DecodedToken {
        return new DecodedToken(tokenWord, text);
    }

    static quoted(text: string): DecodedToken {
        return new DecodedToken(tokenString, text);
    }
}

// Plain tokens keep their spelling in the source.
export type Token = Terminal | DecodedToken;

export function terminal(token: Token): borrow<Terminal, token> {
    return is<DecodedToken>(token) ? token.kind : token;
}
