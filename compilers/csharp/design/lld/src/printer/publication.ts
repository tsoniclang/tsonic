import { design } from "../../design.js";
import type { Symbols } from "./types.js";
import type { Notices } from "./attribute.js";
import type { Publication } from "../tree/publication.js";

export function library(symbols: Symbols, namespaceName: string, rows: Publication[], notices: Notices): string {
    design();
}
