/** [lld]
 * Owns: Launch adapters for exact selected device numbers and capture positions.
 * Excludes: Translating verified kernel code or finding launch sites by host instruction.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Link } from "../frame/link.js";

/** [lld] Emit one adapter per requested launch. The launch owns the answer vector while traversing its decision tree. Create a separate DeviceVariant with a frozen answer set at each leaf, write the requested routines and their host submission there, then leave the leaf. Never reuse routine names, diagnostic rows or allocation numbers from another leaf. Refer to the routine emitted by writeBody in Device, with the selected capture fields only. */
export function writeSubmissions(link: mut<Link>, program: Program, layout: Layout): void {
    design();
}
