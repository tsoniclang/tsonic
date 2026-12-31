/** [lld]
 * Owns: The Cargo and Rustdoc invocations for a selected package or native sources.
 * Check the products against package identity and features. Separate target
 * libraries from host macros and supply the package environment to Rustdoc.
 * Excludes: Selecting a graph, computing store identities and reading the resulting document.
 */

import { design } from "../design.js";
import { Graph } from "./metadata";

/** Emit dependency information or JSON in an exclusive folder. Return Cargo's messages. */
export function inspectCrate(graph: Graph, work: string, options: string[], output: string[]): string {
    design();
}

/** Describe the native modules against products of the selected application. */
export function inspectModules(graph: Graph, work: string, lines: string[], output: string[]): string {
    design();
}

/** Additional Rustdoc options from Cargo's encoded or ordinary environment. */
export function flags(): string[] {
    design();
}
