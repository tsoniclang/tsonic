import { is } from "@platform/core";
import { Id } from "@base/identity/id";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Callable, Invocation } from "@program/targets/control/bodies";
import type { Layout } from "./layout.js";

export function callableType(layout: Layout, type: TypeId): TypeId | null {
    return layout.selection.facts.environmentFree(type) && !layout.releasing.has(type) ? type : null;
}
export function plainTable(layout: Layout, target: Callable, invocation: Invocation): boolean {
    const signature = invocation.signature;
    return !target.exclusive && is<Id<TypeRow>>(signature) && callableType(layout, signature) !== null;
}
