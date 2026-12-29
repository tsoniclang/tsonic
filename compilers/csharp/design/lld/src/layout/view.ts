import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { Suppliers } from "@program/targets/suppliers";
import type { Selection } from "@program/targets/selection/selection";
import type { Outside } from "@program/types/outside";
import type { CallSignature } from "@core/storage/signature";

export function descriptorConversion(program: Program, from: TypeId, to: TypeId): boolean {
    design();
}

export class Alternatives {
    readonly outside: borrow<Outside, selected>;
    readonly bodies: borrow<BodyList, selected>;
    stack: Set<uint32>;
    jobs: Suppliers | null;
    consuming: Set<uint32>;
    functions: Map<uint32, Set<uint32>>;
    suppliers: Map<uint32, Set<uint32>>;
    deliveries: Map<uint32, Set<uint32>>;

    constructor(program: Program, selected: Selection) {
        design();
    }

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
