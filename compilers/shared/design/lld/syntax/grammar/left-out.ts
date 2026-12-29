import { design } from "../../design.js";
import type { Expectation, Production } from "../../platform/vocabulary.js";
import type { Scanner } from "../tokens/scan.js";
export function refusedForm(scanner: Scanner, production: Production, expected: Expectation | null): string | null {
    design();
}
export function otherForm(scanner: Scanner, expected: Expectation, production: Production): string | null {
    design();
}
