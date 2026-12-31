/** [lld]
 * Owns: Entry and driver calls with explicit executor arguments.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { DriverCalls } from "../tree/driver.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

/** [lld] Name the lifetime of an owned stop action as static in the cancellation parameter and the driver type alias when its callable has an environment lifetime. */
export function driverModule(out: mut<Writer>, tree: Tree, calls: DriverCalls): void {
    design();
}
