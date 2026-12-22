import type { Bodies } from "../../dist/check/body-data.js";
import type { Completion } from "../../dist/check/scope-exits.js";
import type { ContextId, ScopeId } from "../../dist/model/ids.js";

export function scopeExits(bodies: Bodies, context: ContextId, scope: ScopeId): Completion[] | null {
    const { inventory } = bodies.context(context);
    if (inventory === null) return null;
    const scopes = bodies.scopes(inventory);
    const index = scopes.exitPosition(scope);
    if (index === null) return null;
    const range = scopes.rangeAt(index);
    return Array.from({ length: range.exitCount() }, (_, i) => scopes.exit(range, i));
}
