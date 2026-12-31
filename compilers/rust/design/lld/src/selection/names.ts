/** [lld]
 * Owns: Private identity names and public identifier escaping.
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

export function publicWord(text: string): string {
    design();
}

export function validModulePrefix(text: string): boolean {
    design();
}

export function requirementName(name: string): string {
    design();
}

export function publicIdentifier(text: string): string {
    design();
}

export function identifier(word: string): string {
    design();
}

export function qualified(path: string, identifier: string): string {
    design();
}

export class RustNames {
    constructor() {
        design();
    }

    reserve(this: mut<RustNames>, scope: string, source: string): void {
        design();
    }

    occupy(this: mut<RustNames>, scope: string, name: string): void {
        design();
    }

    /** [lld] Count competing stems in this Rust scope before requesting a longer spelling. */
    repeated(scope: string, source: string): boolean {
        design();
    }

    /** [lld] Skip the plain spelling only for competing generated names. */
    generated(this: mut<RustNames>, scope: string, source: string, firstSuffix: uint32): string {
        design();
    }

    claim(this: mut<RustNames>, scope: string, source: string): string {
        design();
    }

    prefixed(this: mut<RustNames>, scope: string, source: string, stem: string): string {
        design();
    }
}
