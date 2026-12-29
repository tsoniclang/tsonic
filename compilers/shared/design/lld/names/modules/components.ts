/** [lld]
 * Data and work: Iterative visit, low links, component order and limits
 * Excludes: resolving symbols
 */

import { design } from "../../design.js";
import { type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Closure } from "../bindings/closure.js";

export class Components {
    constructor(syntax: Syntax, closure: Closure) {
        design();
    }

    count(): uint32 {
        design();
    }
    start(group: uint32): uint32 {
        design();
    }
    end(group: uint32): uint32 {
        design();
    }
    file(position: uint32): uint32 {
        design();
    }
}
