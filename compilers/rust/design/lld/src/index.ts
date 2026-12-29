/** [lld]
 * Owns: Rust backend API and assembly entry.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../design.js";
import { type List } from "@platform/list";
import { type ExternalSite, type ExternalType } from "./selection/native.js";
import { type mut, type uint32 } from "@platform/core";
import type { Assembly, Program } from "@program/rows/program";
import { type RustEmission } from "./project/emission.js";

import { RustOptions } from "./selection/options.js";

export function createOptions(): RustOptions {
    design();
}

export function selectEntry(options: mut<RustOptions>, entry: uint32): void {
    design();
}

export function selectNamedEntry(options: mut<RustOptions>, root: uint32, name: string): void {
    design();
}

export function emitRust(assembly: mut<Assembly>, options: RustOptions): RustEmission {
    design();
}

export function externals(program: Program): List<ExternalSite> {
    design();
}
export function externalClasses(program: Program): List<ExternalType> {
    design();
}

export function linkField(
    options: mut<RustOptions>,
    id: string,
    source: string,
    native: string,
    storage: string,
): void {
    design();
}

export function linkClass(options: mut<RustOptions>, id: string, path: string): void {
    design();
}

export function linkFunction(options: mut<RustOptions>, id: string, path: string): void {
    design();
}

export function linkApplication(options: mut<RustOptions>, program: Program, site: uint32, path: string): void {
    design();
}

export function linkValue(options: mut<RustOptions>, conversion: string): void {
    design();
}

export function linkCallback(options: mut<RustOptions>, input: uint32, bound: string): void {
    design();
}

export function linkNeeds(
    options: mut<RustOptions>,
    error: string,
    completion: string | null,
    close: string | null,
    safety: string,
): void {
    design();
}

export function linkMarker(options: mut<RustOptions>, id: string, path: string, derive: boolean): void {
    design();
}

export function linkTrait(options: mut<RustOptions>, id: string, trait: string): void {
    design();
}

export function linkCloneOn(options: mut<RustOptions>, id: string, position: uint32): void {
    design();
}

export function linkBound(options: mut<RustOptions>, id: string, position: uint32, trait: string): void {
    design();
}

export function linkActual(options: mut<RustOptions>, site: uint32, position: uint32, trait: string): void {
    design();
}

export function linkParameter(
    options: mut<RustOptions>,
    site: uint32,
    input: uint32,
    path: List<uint32>,
    trait: string,
): void {
    design();
}
