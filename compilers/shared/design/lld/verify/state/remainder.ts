import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { type Duty, type Evidence } from "./evidence.js";
export function remainder(evidence: Evidence, type: TypeId): IdList<TypeRow> {
    design();
}
export function leniency(evidence: Evidence, type: TypeId): Duty {
    design();
}
