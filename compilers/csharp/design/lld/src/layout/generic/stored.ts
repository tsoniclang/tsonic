import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";

export class StoredForms {
    constructor(program: Program, selected: Selection, definitions: Definitions) {
        design();
    }

    at(number: uint32): uint32 {
        design();
    }
}
