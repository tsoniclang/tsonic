/** [lld]
 * Owns: The public Mojo target entry and external inventory.
 * Apply the numbered native forms and their departure conditions in HLD 01 at the owning step.
 * 1–10, 26–28, 32, 50, 52. Selection resolves directory, file, package instance and authored names in scope. Layout and emit/types retain one definition and its methods. Group imported bindings by module after resolving local collisions. The printer consumes the chosen names without suppressions.
 * 11–15, 33–35. Layout chooses one active case. Emit tests the discriminant or source value once. A selected narrowing links an ArmValue read to the full stamped decision and taken edge. Preserve saves, access and projected work. Use a native lazy operator only if preparation remains conditional. Require the shared loop proof before a range.
 * 16–18, 22–24, 36–38, 46, 48. Expression and statement emission retain the selected operand order, access, address, checks and transfers. Keep preceding unfinished effects ahead of later statements. Reserve storage only for the obligations in HLD 01. Use the same ordered inputs for captures, formatting and spreads.
 * 19–20, 30, 40–43. Cleanup and frame emission preserve the pending outcome, end order, failure replacement, child close, cancellation, wait permissions and selected executor. The writer omits runtime locations by default. Preserve the compiler's own diagnostic positions.
 * 21, 44. Accept sharing only with the common representation, dispatch, rights, cleanup, failure and speed proof. Use selected residual computations.
 * 25, 39, 45, 49, 53. Use the selected continuation, provider, ABI, stable backing, object identity and kernel capabilities. Do not infer a second provider or additional rights.
 * 29, 31, 47, 51. Retain exact numeric and text semantics. Print comments on surviving declarations and statements. Preserve member spacing.
 * Excludes: Constructing a second assembly or issuing body identities in the target.
 */

import { design } from "../design.js";
import { type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import { type MojoEmission } from "./project/emission.js";
import { type ExternalSite, type ExternalType } from "./selection/native.js";
import { MojoOptions } from "./project/options.js";

export function createOptions(): MojoOptions {
    design();
}

export function selectEntry(options: mut<MojoOptions>, entry: uint32): void {
    design();
}

export function selectName(options: mut<MojoOptions>, root: uint32, name: string): void {
    design();
}

export function externals(program: Program): List<ExternalSite> {
    design();
}
export function externalClasses(program: Program): List<ExternalType> {
    design();
}

export function linkFunction(options: mut<MojoOptions>, id: string, module: string, owner: string, name: string): void {
    design();
}

export function linkValue(options: mut<MojoOptions>, conversion: string): void {
    design();
}

export function linkCallback(options: mut<MojoOptions>, input: uint32, module: string, trait: string): void {
    design();
}

export function linkNeeds(options: mut<MojoOptions>, raises: boolean): void {
    design();
}

export function linkTrait(options: mut<MojoOptions>, id: string, trait: string): void {
    design();
}

export function linkBound(options: mut<MojoOptions>, id: string, position: uint32, trait: string): void {
    design();
}

export function linkParameter(
    options: mut<MojoOptions>,
    site: uint32,
    input: uint32,
    path: List<uint32>,
    trait: string,
): void {
    design();
}

export function linkExplicit(options: mut<MojoOptions>, site: uint32, ordinal: uint32): void {
    design();
}

export function linkClass(options: mut<MojoOptions>, id: string, module: string, name: string): void {
    design();
}

/** [lld] Pass the caller’s assembly directly to emitProject, including its advancing stamp source. */
export function emitMojo(assembly: mut<Assembly>, options: MojoOptions): MojoEmission {
    design();
}
