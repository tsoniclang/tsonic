/** [lld]
 * Owns: the body of a method of a library that supplies an interface
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { TypedBody } from "../rows/body.js";
import type { Context } from "../context/context.js";

export function forwarded(context: mut<Context>, reports: mut<Reports>): TypedBody | null {
    design();
}
