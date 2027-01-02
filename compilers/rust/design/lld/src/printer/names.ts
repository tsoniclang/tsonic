import type { Type } from "../tree/type.js";
import type { Run } from "../tree/run.js";
/** [lld]
 * Print const and the domain on parameter declarations only. Uses keep the name.
 * Record an authored item separately from locals and writes. Origins participate in measured source positions even inside a nested pattern.
 * Measure all keys of one match arm together. A new line starts at its alternative bar.
 * Share the unclosed lifetime prefix of type and implementation declarations with the spelling of complete lifetime lists.
 * Owns: Names of bindings, lifetimes, global values and variant patterns.
 * Use the same variant delimiters for a binding, a wildcard and a computed payload.
 * Mark each source occurrence before the printer resolves optional line breaks.
 * Use the word of the particular source arm in a match pattern.
 * Only a real unused environment is a wildcard, irrespective of the words chosen for projections.
 * Use short lower-case lifetime names in declaration order without imposing an arity limit.
 * Keep the address lifetime and the ordered list of inner lifetimes together for nested types.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut, type uint32, type ImplicitlyCopyable } from "@platform/core";
import { type Expression, type Global, VariantPath } from "../tree/expression.js";
import type { Writer } from "./writer.js";
import type { Id } from "@base/identity/id";
import type { RoutineName } from "../tree/routine.js";
import type { CheckedPayload } from "../tree/statement.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";

export function binding(tree: Tree, id: Id<Binding>): string {
    design();
}

/** [lld] The spelling of one name: 'a to 'd, then 'l5 and so on. */
/** [lld] Keep the selected address and content lifetimes as a unit when entering a nested reference. */
export class Names implements ImplicitlyCopyable {
    readonly address: uint32;
    readonly content: uint32;
    readonly several: uint32 | null;
    readonly permanent: boolean;
    readonly inferred: boolean;
    constructor(address: uint32, content: uint32, several: uint32 | null, permanent: boolean, inferred: boolean) {
        design();
    }

    inside(): Names {
        design();
    }

    /** [lld] Supply the selected address and nested content names of one field relative to the current application. */
    field(tree: Tree, type: Type): Names {
        design();
    }

    one(): string {
        design();
    }
}

/** [lld] Spell the ordered list of lifetime arguments using the bound tree positions. */
export function namedArguments(tree: Tree, type: Type, names: Names): string {
    design();
}

export function lifetimeName(number: uint32): string {
    design();
}

/** [lld] The names from 'a on, one for each lifetime that a struct declares. */
export function lifetimePrefix(count: uint32, spelling: string | null): string {
    design();
}
export function declaredLifetimes(count: uint32): string {
    design();
}

/** [lld] The arguments of a named type: one spelling for each of its lifetimes, empty without a lifetime. */
export function lifetimeArguments(count: uint32, spelling: string): string {
    design();
}

export function keyPatterns(out: mut<Writer>, tree: Tree, keys: Run<Expression>): void {
    design();
}

/** [lld] Start a nonempty variant, with an outer optional constructor when selected. */
export function openVariant(out: mut<Writer>, tag: VariantPath): void {
    design();
}

/** [lld] Close the tag and its optional constructor around one payload. */
export function closeVariant(out: mut<Writer>, tag: VariantPath): void {
    design();
}

/** [lld] Attach an authored item declaration to its emitted name and final line. */
export function declarationSite(out: mut<Writer>, word: string): void {
    design();
}

/** [lld] Bind the selected name inside an optional and its native alternative as applicable. */
export function payloadBinding(out: mut<Writer>, tree: Tree, row: CheckedPayload): void {
    design();
}

export function pattern(out: mut<Writer>, tag: VariantPath, bind: boolean): void {
    design();
}

/** [lld] Save an authored binding at this declaration or source write. Ignore generated names, even when printed without a suffix. */
export function origin(out: mut<Writer>, tree: Tree, id: Id<Binding>, declaration: boolean, write: boolean): void {
    design();
}

/** [lld] True for a local name of the author that nothing reads. Its declaration allows the unused name. */
export function unreadName(tree: Tree, id: Id<Binding>): boolean {
    design();
}

export function bindingAttributes(out: mut<Writer>, tree: Tree, id: Id<Binding>): void {
    design();
}

export function globalName(out: mut<Writer>, row: Global): void {
    design();
}

export function routinePath(out: mut<Writer>, item: RoutineName): void {
    design();
}

/** [lld] Print the same constructor path at the break, resumption and displacement. Leave a homogeneous value unwrapped. */
export function payloadVariant(tree: Tree, label: uint32, id: Id<Binding>): string | null {
    design();
}

/** [lld] Append declared type parameters to a lifetime list before closing its angles. */
export function typeParameters(tree: Tree, args: Run<Type> | null, initial: string, declares: boolean): string {
    design();
}

/** [lld] Resolve a public sequence alias by representation and element type. */
export function sequenceAlias(out: mut<Writer>, tree: Tree, type: Type): boolean {
    design();
}

/** [lld] Match the entire type name and return its public alias, including for direct re-exports. */
export function published(tree: Tree, name: string): string {
    design();
}
