import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import { TypeNames } from "@program/types/public-names";
import type { TypeId } from "@types/rows/type-rows";
import type { Transport } from "../../tree/binding.js";
import { PublicRoot, PublicType, type Publication } from "../../tree/publication.js";

/** [lld] Map a scoped package to its top namespaces. Use each logical directory and file as a C# identifier. */
export function packageSpace(name: string, style: boolean): string {
    design();
}

export function memberName(name: string, style: boolean): string {
    design();
}

export class Names {
    readonly shared: borrow<TypeNames, names>;
    readonly style: boolean;
    constructor(names: TypeNames, space: string, style: boolean) {
        design();
    }

    qualify(this: mut<Names>, rows: Publication[]): boolean {
        design();
    }

    owner(root: PublicRoot): string {
        design();
    }

    expose(slot: mut<Transport>, description: PublicType): void {
        design();
    }

    /** [lld] Resolve repeated closed applications by the selected type argument words before the file. Keep equal names in distinct directories. */
    describe(program: Program, id: TypeId, handle: boolean): PublicType {
        design();
    }
}
