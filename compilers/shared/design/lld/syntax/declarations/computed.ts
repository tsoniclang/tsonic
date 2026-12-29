import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { UnitSource } from "../../source/project.js";
import { ParsedFile } from "../events/file.js";
export function parseComputed(unit: owned<UnitSource>, around: List<string>, reports: mut<Reports>): ParsedFile | null {
    design();
}
