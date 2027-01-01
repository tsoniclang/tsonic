/** [lld]
 * Data and work: the terminal and any text decoded while scanning
 * Excludes: interning
 */

import { design } from "../../design.js";
import { type owned, type borrow, type ImplicitlyCopyable } from "../../platform/core.js";
import { type Terminal } from "./terminals.js";

/** [lld]
 * Keep text only for an escaped name or a quoted string. The factories
 * bind that text to its actual terminal. No other terminal has decoded text.
 */
export class DecodedToken implements ImplicitlyCopyable {
    readonly kind: Terminal;
    readonly text: string;
    private constructor(kind: Terminal, text: owned<string>) {
        design();
    }
    static word(text: string): DecodedToken {
        design();
    }
    static quoted(text: string): DecodedToken {
        design();
    }
}

export type Token = Terminal | DecodedToken;

/** [lld] Lend the terminal stored in the token, including a decoded token. */
export function terminal(token: Token): borrow<Terminal, token> {
    design();
}
