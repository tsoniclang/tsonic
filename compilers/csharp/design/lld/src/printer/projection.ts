import { design } from "../../design.js";
import type { Symbols } from "./types.js";
import type { Notices } from "./attribute.js";
import type { Publication } from "../tree/publication.js";

export function projections(
    symbols: Symbols,
    api: mut<string[]>,
    lines: mut<string[]>,
    rows: Publication[],
    notices: Notices,
): void {
    design();
}
