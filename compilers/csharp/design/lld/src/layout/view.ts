import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { CallSignature } from "@core/storage/signature";

export function descriptorConversion(program: Program, from: TypeId, to: TypeId): boolean {
    design();
}

/** [lld] CLR dispatch tables from selected targets, callback suppliers and result dispatch families. */
export class Alternatives {
    readonly selected: borrow<Selection, selected>;
    consuming: Set<uint32>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(program: Program, selected: Selection) {
        design();
    }

    /** [lld] Register a concrete selected supplier once. No traversal of callee code or assignments. */
    add(this: mut<Alternatives>, type: uint32, id: uint32): void {
        design();
    }

    available(type: uint32): boolean {
        design();
    }

    requirement(program: Program, type: uint32, position: uint32): CallSignature {
        design();
    }
}
