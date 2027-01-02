import type { Families } from "../layout/definitions.js";
/** [lld]
 * Reserve native disposal trait names only when a supplied task reaches such a choice.
 * Reserve the identity trait before claiming user type names in that module.
 * Allocate a local trait for a checked record question about a type parameter. Other type tests use their own representation.
 * Keep generated union projection names in the same namespace as the other native trait names.
 * Each used constructor arity gets one collision-free trait name in the type module.
 * Reserve each associated constant trait in the types module using the shared evaluation position.
 * Claim the read projection name in the types module alongside its other traits.
 * Name a lexical overload trait from its source caller and Operation. Reserve it in the same namespace as the interface traits.
 * Prefer the selected record declaration name for a retained record family. Keep anonymous record naming for the other cases.
 * After allocating the family, reserve an independent closed alias in its own module when selection supplies one.
 * Reserve generic definition names in their defining modules using the declaration spelling.
 * The declared union pattern connects an actual alternative to its representative. Never infer the correspondence from its spelling.
 * Take the union payload stem from the shared definition for every selected family, with Rust style, loan spelling and collision handling here. Use the declaration stem for the retained generic type.
 * Reserve and allocate the marker and its distinct total and fallible routes in the generated type namespace.
 * Reserve the static requirement heads before assigning any spelling in the shared type namespace. Allocate only the first name of each witness group and reuse it at later witnesses.
 * Reserve each static trait in the type namespace alongside tagged and dynamic types, in selected order.
 * Claim the enum names and variant spellings once for the selected tagged family. Transfer those spellings to each closed application by the retained arm mapping, including nullable partners.
 * Owns: Selected class, union and routine names, including loan companions and per-enum case collisions.
 * Reserve and claim names only for final representatives. Reuse their exact positions for later applications. Bind a union alias to the existing word indices of the representative and its selected arms.
 * Use the declaration stem for a generic group when concrete specializations coexist.
 * Use the same prelude reservation for declarations and consumer aliases.
 * Give disjoint concrete applications of a generic receiver distinct name scopes. Preserve the words reserved for its open methods.
 * Claim open member names including suffixes before claiming names on any concrete application.
 * Excludes: Rediscovering selection, reachability or effects.
 * Reserve and allocate the local end marker in the same namespace as all other generated types.
 */

import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { StructNames } from "../layout/class.js";
import type { Selected } from "./exports.js";
import { ItemNames } from "../layout/layout.js";
import { RoutineName } from "../tree/routine.js";
import type { OutputModules } from "./modules.js";

/** [lld] Use the configured type style before reserving names in a module or enum. Native discovery has no module plan and uses the default style for generated names. */
export function structNames(
    program: Program,
    selected: Selected | null,
    modules: OutputModules | null,
    families: Families | null,
): StructNames {
    design();
}

/** [lld] Allocate a separate name for every selected routine instance, even when two instantiations have the same suggested spelling. Reserve all styled stems before claiming them. Record a self receiver only for a local inherent member with its applied owner as the receiver type. Sequence workers keep their explicit input. */
export function itemNames(program: Program, output: Selected, modules: OutputModules, families: Families): ItemNames {
    design();
}

export function routinePath(item: RoutineName): string {
    design();
}

/** [lld] Keep the standard Rust types, operations and constructors visible in every declaration and import scope. */
export function preludeName(text: string): boolean {
    design();
}
