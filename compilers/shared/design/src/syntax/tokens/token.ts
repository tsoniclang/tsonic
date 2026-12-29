import { design } from "../../design.js";
import { type ImplicitlyCopyable } from "../../platform/core.js";
import { type Terminal } from "./terminals.js";
export class EscapedName implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) {
        design();
    }
}
export class QuotedString implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) {
        design();
    }
}
export type Token = Terminal | EscapedName | QuotedString;
export function terminal(token: Token): Terminal {
    design();
}
