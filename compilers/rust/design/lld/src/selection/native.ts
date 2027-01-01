/** [lld]
 * Owns: Rust inputs, results and signatures for provider calls.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import type { StructNames } from "../layout/class.js";
import type { ClassLayout } from "@core/storage/layout";
import { type owned, type ImplicitlyCopyable, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

export class ExternalInput implements ImplicitlyCopyable {
    readonly convention: string;
    readonly type: string;
    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly callbackResult: string | null;

    constructor(program: Program, names: StructNames, type: TypeId, content: PassingMode) {
        design();
    }
}

export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly method: boolean;
    readonly fails: boolean;
    inputs: List<ExternalInput>;
    readonly result: ExternalInput;

    constructor(program: Program, names: StructNames, external: External) {
        design();
    }
}

export class ExternalType implements ImplicitlyCopyable {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly parameters: uint32;
    readonly identity: boolean;

    constructor(program: Program, id: owned<string>, layout: ClassLayout) {
        design();
    }
}

export function externalSites(program: Program): List<ExternalSite> {
    design();
}

export function externalTypes(program: Program): List<ExternalType> {
    design();
}
