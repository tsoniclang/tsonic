/** [lld]
 * Data and work: What to write instead of a form of TypeScript that the language does not have. The expected token,
 *   the production and the token there decide
 * Excludes: what follows, and names
 */

import { design } from "../../design.js";
import type { Expectation, Production } from "../../platform/vocabulary.js";
import type { Scanner } from "../tokens/scan.js";

export function refusedForm(scanner: Scanner, production: Production, expected: Expectation | null): string | null {
    design();
}

export function otherForm(scanner: Scanner, expected: Expectation, production: Production): string | null {
    design();
}
