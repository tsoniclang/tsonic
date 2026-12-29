import { design } from "../../../design.js";
import { TypeContents } from "@program/types/type-contents";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export class PublicOwnership {
    readonly contents: borrow<TypeContents, contents>;

    constructor(program: Program, contents: TypeContents) {
        design();
    }

    privateState(id: TypeId): boolean {
        design();
    }

    handle(program: Program, id: TypeId): boolean {
        design();
    }
}
