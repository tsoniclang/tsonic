import { invalidRange, isUint32, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { emitProject, type RustEmission } from "./project/emission.js";
import { RustOptions } from "./selection/options.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

export function createOptions(): RustOptions { return new RustOptions(); }

export function selectEntry(options: mut<RustOptions>, entry: uint32): void {
    // Nothing after this file asks whether a position is an unsigned number of 32 bits.
    if (!isUint32(entry)) invalidRange("Invalid position");
    options.select(entry);
}
export function emitRust(program: Program, options: RustOptions): RustEmission { return emitProject(program, options); }
