import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { TypedBody } from "../rows/body.js";
import type { Context } from "../context/context.js";
export function compilerPlaces(context: mut<Context>, body: TypedBody, reports: mut<Reports>): void {
    design();
}
