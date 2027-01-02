/** [lld]
 * Data and work: Intern ordered runs of type ids and parameter modes
 * Excludes: sorting callable inputs
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import { type mut, type uint32 } from "../../platform/core.js";
import {
    Input,
    Passing,
    TypeRange,
    type ParameterList,
    type Signature,
    type TypeId,
    type TypeList,
    type TypeRow,
} from "./type-rows.js";

export class Sequences {
    constructor() {
        design();
    }

    extend(this: mut<Sequences>, prefix: uint32, type: TypeId): uint32 {
        design();
    }

    /** The sequence of `extend` if it exists. Adds none. */
    known(prefix: uint32, type: TypeId): uint32 | null {
        design();
    }

    intern(this: mut<Sequences>, items: TypeList): uint32 {
        design();
    }

    retain(this: mut<Sequences>, rows: Arena<TypeRow>, domain: uint32, items: TypeList): TypeRange {
        design();
    }

    argument(range: TypeRange, slot: uint32): TypeId {
        design();
    }

    /** [lld] Look up an existing input key with the given referent domain
     * and the signature's unchanged ordered access modes. Missing prefixes
     * denote an absent signature. A lookup cannot grow any table. */
    knownInputs(domain: uint32, signature: Signature): uint32 | null {
        design();
    }

    inputs(this: mut<Sequences>, domain: uint32, parameters: ParameterList): uint32 {
        design();
    }

    passing(this: mut<Sequences>, parameters: ParameterList): Passing {
        design();
    }

    input(signature: Signature, position: uint32): Input {
        design();
    }
}
