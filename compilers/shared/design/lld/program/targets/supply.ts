/** [lld]
 * Owns: Match external demands with available links
 * Excludes: Loading a package
 */

import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import type { ExternalKey } from "../../core/storage/key.js";
import { type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Program } from "../rows/program.js";

export class Supply {
    constructor(program: Program, used: IdList<ExternalKey>, links: List<string>) {
        design();
    }

    at(position: uint32): uint32 | null {
        design();
    }

    repeated(position: uint32): boolean {
        design();
    }
}
