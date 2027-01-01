/** [lld] Which parameters of its class a body depends on. A value that only moves or ends has the same text for every type. A read, a loan, a copy or a comparison has not. A call takes over the exposures of its callee until nothing changes. */
import { design } from "../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceId } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import { type Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] What a body needs to know about the parameters of its class, before its members are grouped. */
export class Exposures {
    constructor(program: Program, layout: Layout, generics: Generics, source: Definitions, given: PairIndex) {
        design();
    }

    at(id: InstanceId, position: uint32): boolean {
        design();
    }

    refused(id: InstanceId): boolean {
        design();
    }

    /** [lld] Whether the body has the same text for every argument of its class. */
    none(program: Program, id: InstanceId, owner: TypeId): boolean {
        design();
    }
}

export function genericOwner(program: Program, body: uint32): TypeId | null {
    design();
}
