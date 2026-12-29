import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { Place } from "../types/publication.js";
export function resultPlaces(
    bindings: Bindings,
    headers: mut<Headers>,
    declaration: DeclarationId,
    signature: TypeId,
    reports: mut<Reports>,
): List<Place> | null {
    design();
}
