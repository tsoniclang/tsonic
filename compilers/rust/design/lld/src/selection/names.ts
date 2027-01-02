/** [lld]
 * Reserve _ts0_stride for the layout marker alongside the private ts0_ prefix.
 * Owns: Private identity names and public identifier escaping.
 * Avoid an open implementation’s reserved or occupied words when claiming a specialized member.
 * Keep a leading underscore run before the getter prefix. A preserved non-ASCII uppercase scalar
 * requires the snake case exception for its field and getter. Append type suffixes without a separator.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ClosureId, InstanceId, ExternalId } from "@core/storage/key";

export function functionName(id: InstanceId): string {
    design();
}

export function externalName(id: ExternalId): string {
    design();
}

export function supplierTag(id: TypeId): string {
    design();
}
export function arrowName(id: TypeId): string {
    design();
}
export function arrowPath(id: TypeId): string {
    design();
}
export function closureName(id: ClosureId): string {
    design();
}

/** [lld] Rust 1.98.1, edition 2024. Prefix the five forms which cannot be raw identifiers. Use underscores for unsupported characters and protect generated names. */
export function publicWord(text: string): string {
    design();
}

/** [lld] Apply shared word formatting for Rust types and enum variants before namespace allocation. */
export function fieldParameter(word: string, styleNames: boolean, index: uint32): string | null {
    design();
}

export function getterName(word: string, styleNames: boolean): string {
    design();
}

export function typeWord(source: string, styleNames: boolean): string {
    design();
}

/** [lld] Functions, methods, fields, arguments and locals have the same Rust style. */
export function valueWord(source: string, styleNames: boolean): string {
    design();
}

/** [lld] Style a named constant or static before assigning its Rust home. */
export function constantWord(source: string, styleNames: boolean): string {
    design();
}

/** [lld] Give a module component one Rust spelling shared by file emission and public paths. */
export function moduleWord(source: string, styleNames: boolean): string {
    design();
}

export function validModulePrefix(text: string): boolean {
    design();
}

/** [lld] A lexical overload gets a distinct method in the compiler namespace, shared by every caller carrying this need. */
export function operationName(name: string, need: uint32): string {
    design();
}

export function requirementName(name: string): string {
    design();
}

export function publicIdentifier(text: string): string {
    design();
}

/** [lld] Apply the fixed raw spelling for strict and reserved keywords. Contextual words in ordinary identifier positions stay unchanged. */
export function identifier(word: string): string {
    design();
}

export function qualified(path: string, member: string, styleNames: boolean): string {
    design();
}

export class RustNames {
    constructor() {
        design();
    }

    reserve(this: mut<RustNames>, scope: string, source: string): void {
        design();
    }

    /** [lld] Resolve an authored declaration after reserving exact source words in its namespace. Prefer the unchanged authored name over a prefixed fallback. Shadowing reuses the same spelling. */
    authored(scope: string, source: string): string {
        design();
    }

    /** [lld] Reserve the spelling in the Rust namespace, where a raw identifier and its ordinary spelling name the same item. */
    occupy(this: mut<RustNames>, scope: string, name: string): void {
        design();
    }

    /** [lld] Count competing stems in this Rust scope before requesting a longer spelling. */
    repeated(scope: string, source: string): boolean {
        design();
    }

    /** [lld] Claim a module component within its parent. Prefer the authored component, then a distinguishing file or directory word, preserving already styled source words. Preserve reservations and apply a private embedding prefix before keyword escaping. */
    moduleName(
        this: mut<RustNames>,
        scope: string,
        source: string,
        directory: boolean,
        stem: string,
        styleNames: boolean,
    ): string {
        design();
    }

    /** [lld] Take the exact word if it is free. The caller tries alternatives before numbering. */
    /** [lld] Reuse a local spelling within its lexical scope for shadowing and repeated field selection. Never use this cache for different closed routines. Give changed spellings a word if an unchanged spelling is already reserved. */
    styled(this: mut<RustNames>, scope: string, source: string, proposed: string, suffix: string): string {
        design();
    }

    available(this: mut<RustNames>, source: string): string | null {
        design();
    }

    // Reserve the next free upper camel case spelling in the same namespace as values.
    claimType(this: mut<RustNames>, scope: string, source: string): string {
        design();
    }

    claim(this: mut<RustNames>, scope: string, source: string): string {
        design();
    }

    /** [lld] Select a free name in this application and any overlapping open scope. */
    scoped(this: mut<RustNames>, scope: string, source: string, stem: string, parent: string | null): string {
        design();
    }
    prefixed(this: mut<RustNames>, scope: string, source: string, stem: string): string {
        design();
    }
}
