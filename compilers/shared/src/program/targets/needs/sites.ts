import { Error } from "../../../platform/core.js";
import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { borrow } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "../publication/select.js";
import type { Need, NeedId, Site } from "./need.js";

export class Needs {
    constructor(program: Program, selected: Selection) {
        throw new Error("Unfinished sites checkpoint");
    }
    at(id: NeedId): borrow<Need, this> {
        throw new Error("Unfinished sites checkpoint");
    }
    of(own: DeclarationId): IdList<Need> {
        throw new Error("Unfinished sites checkpoint");
    }
    here(own: DeclarationId, site: Site): IdList<Need> {
        throw new Error("Unfinished sites checkpoint");
    }
}
