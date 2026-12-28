import { IdList } from "@base/identity/list";
import { FieldValue } from "../../tree/expression.js";
import type { TypeId } from "@types/rows/type-rows";
import type { mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { wayAcross, wayLocal } from "../../layout/counts.js";
import { type RuntimeFunction, runtimeKeepLocal, runtimeLeave, runtimeLeaveAcross, runtimeRetain, runtimeRetainAcross, runtimeShare,
    runtimeShareAcross, runtimeUpgrade, runtimeUpgradeAcross } from "../../runtime/catalog.js";
import { type ExpressionId, invoke1, object, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

function call(link: mut<Link>, needed: RuntimeFunction, input: ExpressionId): ExpressionId {
    const binding = link.runtime(needed);
    const callee = reference(link.tree, binding);
    return invoke1(link.tree, callee, input);
}

// `handle` is the type of the `Shared`.
export function share(link: mut<Link>, layout: Layout, handle: TypeId, value: ExpressionId): ExpressionId {
    if (!layout.releasing.has(handle)) {
        let fields = new IdList<FieldValue>();
        fields.append(link.tree.fields.add(new FieldValue("value", value)));
        return object(link.tree, fields);
    }
    const way = layout.threads.at(handle);
    if (way.same(wayAcross)) return call(link, runtimeShareAcross, value);
    const made = call(link, runtimeShare, value);
    return way.same(wayLocal) ? call(link, runtimeKeepLocal, made) : made;
}

// `handle` is the type of the `Weak`.
export function upgrade(link: mut<Link>, layout: Layout, handle: TypeId, value: ExpressionId): ExpressionId {
    return call(link, layout.threads.at(handle).same(wayAcross) ? runtimeUpgradeAcross : runtimeUpgrade, value);
}

// The function that adds an owner.
export function retainer(link: mut<Link>, layout: Layout, handle: TypeId): ExpressionId {
    const binding = link.runtime(layout.threads.at(handle).same(wayAcross) ? runtimeRetainAcross : runtimeRetain);
    return reference(link.tree, binding);
}

// Gives one owner away and tells whether it was the last one.
export function leave(link: mut<Link>, layout: Layout, handle: TypeId, value: ExpressionId): ExpressionId {
    return call(link, layout.threads.at(handle).same(wayAcross) ? runtimeLeaveAcross : runtimeLeave, value);
}
