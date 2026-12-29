/** [lld]
 * Data and work: Place declaration edges using slots supplied by the grammar
 * Excludes: recovering roles from child cases
 */

import { design } from "../../design.js";
import { ParameterRole, ModuleAction, LinkRole } from "../tokens/declaration-roles.js";
import type { Children } from "./events.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type Child } from "../nodes/children.js";
import {
    Constructor,
    Decorator,
    Field,
    Link,
    ModuleConstant,
    ModuleList,
    OperatorKey,
    Parameter,
    Parameters,
} from "../nodes/declaration.js";

export class Prefix implements ImplicitlyCopyable {
    readonly slot: uint32;
    readonly decorator: Child | null;
    readonly restricted: boolean;
    readonly frozen: boolean;

    constructor(slot: uint32, decorator: Child | null, restricted: boolean, frozen: boolean) {
        this.slot = slot;
        this.decorator = decorator;
        this.restricted = restricted;
        this.frozen = frozen;
    }
}

export const plain = new Prefix(0, null, false, false);

export function parameters(parts: Children, prefix: Prefix, types: Child | null, receiver: Child | null): Parameters {
    design();
}

export function constructorMember(parts: Children, prefix: Prefix, external: boolean): Constructor {
    design();
}

export function field(parts: Children, prefix: Prefix): Field {
    design();
}

export function constantMember(parts: Children, prefix: Prefix): ModuleConstant {
    design();
}

export function parameter(parts: Children, role: ParameterRole): Parameter {
    design();
}

export function moduleList(parts: Children, action: ModuleAction, path: Child | null, whole: boolean): ModuleList {
    design();
}

export function moduleLink(parts: Children, role: LinkRole): Link {
    design();
}

export function operatorKey(parts: Children): OperatorKey {
    design();
}

export function decorator(parts: Children): Decorator {
    design();
}
