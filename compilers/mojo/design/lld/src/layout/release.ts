/** [lld]
 * Owns: Mojo end representation and provider ownership.
 * Excludes: Calculating observable, throwing or suspending ends.
 */

import type { Uint32Vector } from "@base/identity/uint32-vector";
import { design } from "../../design.js";
import type { ClassLayout } from "@core/storage/layout";
import { type origins, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import { Releasing as Owners } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";

export function foreignClassName(program: Program, type: TypeId): string | null {
    design();
}

export function providerOwns(layout: ClassLayout): boolean {
    design();
}

/** [lld] Which types have a planned release. A type that copies implicitly never has one, also if its address leads back to a type that owns it. */
export class Releasing {
    /** [lld] One for precisely the closed types requiring a planned end, excluding automatic destruction. Share this set with the projection of replacements behind loans. */
    readonly needsPlan: Uint32Vector;
    /** [lld] Native whole-value owners selected for release. */
    readonly owners: origins<Owners, selection>;

    constructor(program: Program, selection: Selection) {
        design();
    }

    has(type: TypeId): boolean {
        design();
    }
    requiresPlan(type: TypeId): boolean {
        design();
    }
    whole(type: TypeId): boolean {
        design();
    }
    throws(type: TypeId): boolean {
        design();
    }
    hookThrows(type: TypeId): boolean {
        design();
    }
    group(type: TypeId): uint32 | null {
        design();
    }
}
