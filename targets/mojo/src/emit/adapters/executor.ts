// Lowering §§22.3–5. One cell per executor and nominal payload type.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import { runtimeState } from "../../runtime/catalog.js";
import { Specialize } from "../../tree/expression.js";
import { type Type } from "../../tree/type.js";
import { type ExpressionId, integer, invoke2, load } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

// Constants, native library states, then the callback table. The program assigns
// the number once. The loop allocates its own instance only on first use.
export function executorState(link: mut<Link>, loop: ExpressionId, position: uint32, type: Id<Type>): ExpressionId {
    const number = integer(link.tree, link.layout.bits.behind() + position);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const maker = link.runtime(runtimeState);
    const callee = link.tree.expressions.add(new Specialize(maker, run));
    const pointer = invoke2(link.tree, callee, loop, number);
    return load(link.tree, pointer, true);
}
