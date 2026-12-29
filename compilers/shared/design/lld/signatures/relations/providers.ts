import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";
export function bindProviders(bindings: mut<Bindings>, headers: Headers, reports: mut<Reports>): boolean {
    design();
}
