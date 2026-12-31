/** [lld]
 * Owns: The public Mojo target entry and external inventory.
 * Apply the rules in compilers/shared/design/hld/output.md at the owning step.
 * 1–18, 23, 25, 29. Selection plans names and modules. Apply the shared formatter before reserving names. The linker reads the chosen import. The printer groups references by their module.
 * 19–22, 24, 26–28, 30, 70–71. Keep receiver methods in their declaring struct and preserve selected call and declaration order.
 * 31–40. Emit lazy operations on proven edges, reuse selected narrowings and require a shared loop proof for ranges.
 * 41–56. Retain operand order, access, addresses, checks and transfers, including in captures, formatting and spreads.
 * 57–61, 64–69. Preserve outcomes, cleanup, suspension, provider and ABI. Keep locations for compiler diagnostics.
 * 62–63. Require shared equivalence for sharing generic definitions. Keep selected residual computations.
 * 72–81. Preserve comments and use the printer for native layout. Record measured departures in HLD 01.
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
