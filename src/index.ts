import type { List } from "@platform/list";
import { type ExternalSite, type ExternalType, externalSites, externalTypes } from "./selection/native.js";
import { invalidRange, isUint32, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { emitProject, type RustEmission } from "./project/emission.js";
import { validPath } from "./selection/links.js";
import { RustOptions } from "./selection/options.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

export function createOptions(): RustOptions { return new RustOptions(); }

export function selectEntry(options: mut<RustOptions>, entry: uint32): void {
    // Nothing after this file asks whether a position is an unsigned number of 32 bits.
    if (!isUint32(entry)) invalidRange("Invalid position");
    options.select(entry);
}
export function emitRust(program: Program, options: RustOptions): RustEmission { return emitProject(program, options); }

export function externals(program: Program): List<ExternalSite> { return externalSites(program); }
export function externalClasses(program: Program): List<ExternalType> { return externalTypes(program); }

export function linkClass(options: mut<RustOptions>, id: string, path: string): void {
    options.classes.begin(id, path);
    options.classes.finish("none", false);
}

export function linkFunction(options: mut<RustOptions>, id: string, path: string): void {
    options.links.begin(id, path);
}

export function linkValue(options: mut<RustOptions>, conversion: string): void {
    options.links.value(conversion);
}

export function linkCallback(options: mut<RustOptions>, input: uint32, bound: string): void {
    if (!isUint32(input)) invalidRange("Invalid callback position");
    options.links.callback(input, bound);
}

export function linkNeeds(options: mut<RustOptions>, error: string, waits: boolean): void {
    options.links.finish(error, waits);
}

export function linkMarker(options: mut<RustOptions>, id: string, path: string, derive: boolean): void {
    if (validPath(path)) options.markers.add(id, path, derive);
}
