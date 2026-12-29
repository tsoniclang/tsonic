/** [lld]
 * Owns: Mojo end representation and provider ownership.
 * Excludes: Calculating observable, throwing or suspending ends.
 */

import { design } from "../../design.js";
import type { ClassLayout } from "@core/storage/layout";
import type { uint32, origins } from "@platform/core";
import type { Selection } from "@program/targets/control/select";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Environments } from "./environment.js";
import type { Releasing as Owners } from "@program/targets/releasing";

export function foreignClassName(program: Program, type: TypeId): string | null {
    design();
}

export function providerOwns(layout: ClassLayout): boolean {
    design();
}

export class Releasing {
    constructor(program: Program, selection: Selection, environments: Environments) {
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

    /** [lld] Native whole-value owners selected for release. */
    readonly owners: origins<Owners, selection>;
}
