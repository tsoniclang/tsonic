import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { is, type mut, type uint32 } from "@platform/core";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { type Link, type Links, validPath } from "../../selection/links.js";
import { externalName } from "../../selection/names.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Foreign, Variable } from "../../tree/expression.js";
import { Effects, Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter } from "../../tree/type.js";
import type { Layout } from "../../layout/layout.js";
import { Forms, contentType } from "../types/typing.js";

function checked(program: Program, external: External, links: Links): Link | Refusal {
    const site = siteOf(program, external.origin);
    const link = links.find(external.rules.id);
    if (link === null) return unsupported("RUST", "unlinked native function", site);
    if (!validPath(link.path)) return new Refusal("RUST_LINK", "Expected a Rust function path", site);
    if (link.count !== external.signature.inputs.count + 1) return new Refusal("RUST_LINK", "Supply one conversion per input and one for the result", site);
    if (link.waits || !link.direct || !external.signature.content.owned()) return unsupported("RUST", "native conversion", site);
    if (external.rules.effects.device !== null) return unsupported("RUST", "device function", site);
    if (link.error !== "none" && link.error !== "failure") return unsupported("RUST", "native error conversion", site);
    if (link.error !== "none" && !external.rules.effects.mayFail) {
        return new Refusal("RUST_LINK", "A fallible native call needs a failure edge", site);
    }
    return link;
}

// One wrapper per closed external function. Callers retain the signature
// verified by the shared compiler even when the Rust function is infallible.
export function foreign(tree: mut<Tree>, program: Program, id: ExternalId, links: Links, layout: Layout): Refusal | null {
    const forms = new Forms(program, layout);
    const external = program.rows.externals.at(id);
    const link = checked(program, external, links);
    if (is<Refusal>(link)) return link;
    const signature = external.signature;
    const site = siteOf(program, external.origin);
    let parameters = new IdList<Parameter>();
    let argumentsList = new IdList<Expression>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "native argument", site);
        const name = tree.bindings.add(new Binding(null, false, null));
        parameters.append(tree.parameters.add(new Parameter(name, type)));
        argumentsList.append(tree.expressions.add(new Variable(name)));
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return unsupported("RUST", "native result", site);
    const args = tree.expressions.run(argumentsList);
    const call = tree.expressions.add(new Foreign(link.path, args));
    const fails = external.rules.effects.mayFail;
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(call, fails && link.error === "none", false)));
    const body = tree.block(rows);
    const inputs = tree.parameters.run(parameters);
    tree.items.add(new Routine(externalName(id), inputs, result, body, new Effects(fails, false, false)));
    return null;
}
