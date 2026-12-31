/** [lld]
 * Owns: Entry and driver calls with explicit executor arguments.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { DriverCalls } from "../tree/driver.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function driverModule(out: mut<Writer>, tree: Tree, calls: DriverCalls): void {
    design();
}
