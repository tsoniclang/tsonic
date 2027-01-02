/** [lld]
 * Split the element operation into its cleanup policy and executor bit.
 * An open atomic instruction names the bound element. The native trait selects the matching cell and the representation of the observed value.
 * Owns: Checked element and growth rows of a machine instruction.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { type Carrier } from "@types/rows/carrier";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Kind } from "@types/domains/domains";
import type { RoutineName } from "./routine.js";

export class MachineElement implements ImplicitlyCopyable {
    readonly carrier: Carrier | null;
    readonly kind: Kind;
    readonly address: boolean;
    readonly word: string | null;
    readonly policy: uint32;

    readonly executor: boolean;
    constructor(carrier: Carrier | null, kind: Kind, address: boolean, operation: uint32, word: string | null) {
        design();
    }
}

import type { Block } from "./block.js";

export class Growth implements ImplicitlyCopyable {
    readonly routine: RoutineName;
    readonly fails: boolean;
    readonly executor: boolean;

    readonly failure: Block | null;

    constructor(routine: RoutineName, fails: boolean, executor: boolean, failure: Block | null) {
        design();
    }
}

export function atomicName(kind: Kind): string | null {
    design();
}
