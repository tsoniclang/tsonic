import { ParameterRole, ModuleAction, LinkRole } from "../tokens/declaration-roles.js";
import type { Children } from "./events.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type Child, Siblings } from "../nodes/children.js";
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
    let first = prefix.slot + 1;
    if (types !== null) {
        first += 1;
    }
    if (receiver !== null) {
        first += 1;
    }
    return new Parameters(types, receiver, parts.from(first));
}

export function constructorMember(parts: Children, prefix: Prefix, external: boolean): Constructor {
    const name = prefix.slot;
    const inputs = parts.count - name - 1;
    if (external) {
        return new Constructor(parts.at(name), new Siblings(name + 1, inputs), null, prefix.restricted);
    }
    return new Constructor(parts.at(name), new Siblings(name + 1, inputs - 1), parts.last(), prefix.restricted);
}

export function field(parts: Children, prefix: Prefix): Field {
    return new Field(parts.at(prefix.slot), parts.last(), prefix.restricted, prefix.frozen);
}

export function constantMember(parts: Children, prefix: Prefix): ModuleConstant {
    const name = prefix.slot;
    const annotation = parts.count - name === 3 ? parts.at(name + 1) : null;
    return new ModuleConstant(parts.at(name), annotation, parts.last(), false, prefix.restricted);
}

export function parameter(parts: Children, role: ParameterRole): Parameter {
    return new Parameter(role, parts.at(0), parts.optional(1));
}

export function moduleList(parts: Children, action: ModuleAction, path: Child | null, whole: boolean): ModuleList {
    const links = new Siblings(0, path === null ? parts.count : parts.count - 1);
    return new ModuleList(action, links, path, whole);
}

export function moduleLink(parts: Children, role: LinkRole): Link {
    return new Link(role, parts.at(0), parts.optional(1));
}

export function operatorKey(parts: Children): OperatorKey {
    return new OperatorKey(parts.at(0), parts.at(1));
}

export function decorator(parts: Children): Decorator {
    return new Decorator(parts.at(0));
}
