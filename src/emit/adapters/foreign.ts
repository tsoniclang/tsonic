import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { is, type mut, type uint32 } from "@platform/core";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { type Link, type Links, validPath } from "../../selection/links.js";
import { externalName } from "../../selection/names.js";
import { Binding } from "../../tree/binding.js";
import { placeText } from "../frame/link.js";
import { Adapt, Address, Cast, type Expression, Foreign, Variable } from "../../tree/expression.js";
import { Effects, Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type Type, Parameter } from "../../tree/type.js";
import type { Layout } from "../../layout/layout.js";
import { Forms, contentType } from "../types/typing.js";

function checked(program: Program, external: External, links: Links): Link | Refusal {
    const site = siteOf(program, external.origin);
    const link = links.find(external.rules.id);
    if (link === null) return unsupported("RUST", "unlinked native function", site);
    if (!validPath(link.path)) return new Refusal("RUST_LINK", "Expected a Rust function path", site);
    if (link.count !== external.signature.inputs.count + 1) return new Refusal("RUST_LINK", "Supply one conversion per input and one for the result", site);
    if (link.waits || !external.signature.content.owned()) return unsupported("RUST", "native conversion", site);
    if (external.rules.effects.device !== null) return unsupported("RUST", "device function", site);
    if (link.error !== "none" && link.error !== "failure" && link.error !== "debug" && link.error !== "name" && link.error !== "display") return unsupported("RUST", "native error conversion", site);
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
        const variable = tree.expressions.add(new Variable(name));
        const value = incoming(tree, variable, links.conversion(link, i), type);
        if (value === null) return unsupported("RUST", "native input conversion", site);
        argumentsList.append(value);
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return unsupported("RUST", "native result", site);
    const args = tree.expressions.run(argumentsList);
    const raw = tree.expressions.add(new Foreign(link.path, args, link.error, placeText(program, external.origin)));
    const call = outgoing(tree, raw, links.conversion(link, signature.inputs.count), result);
    if (call === null) return unsupported("RUST", "native result conversion", site);
    const fails = external.rules.effects.mayFail;
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Return(call, fails, false)));
    const body = tree.block(rows);
    const inputs = tree.parameters.run(parameters);
    tree.items.add(new Routine(externalName(id), inputs, result, body, new Effects(fails, false, false, null)));
    return null;
}

function incoming(tree: mut<Tree>, value: Id<Expression>, form: string, type: Type): Id<Expression> | null {
    if (form === "direct") return value;
    if (form === "&") {
        if (type.name === "&" || type.name === "&mut") return value;
        return tree.expressions.add(new Address(value, false, true));
    }
    if (form === "&mut") return type.name === "&mut" ? value : null;
    if (form === "usize" && type.name === "u64") return tree.expressions.add(new Cast(value, "usize"));
    if (form === "isize" && type.name === "i64") return tree.expressions.add(new Cast(value, "isize"));
    const inner = type.inner;
    if (form === "string" && type.name === "tsonic_runtime::Text") return tree.expressions.add(new Adapt(value, form));
    if (inner !== null && type.name === "&" && tree.types.at(inner).name === "tsonic_runtime::Text") {
        if (form === "str" || form === "ref-string") return tree.expressions.add(new Adapt(value, form));
    }
    return null;
}

function outgoing(tree: mut<Tree>, value: Id<Expression>, form: string, type: Type): Id<Expression> | null {
    if (form === "direct" || form === "never") return value;
    if (form === "usize" && type.name === "u64") return tree.expressions.add(new Cast(value, "u64"));
    if (form === "isize" && type.name === "i64") return tree.expressions.add(new Cast(value, "i64"));
    if (form === "char" && type.name === "u32") return tree.expressions.add(new Cast(value, "u32"));
    if (form === "copy") return tree.expressions.add(new Adapt(value, form));
    if (type.name !== "tsonic_runtime::Text") return null;
    if (form === "string") return tree.expressions.add(new Adapt(value, "from-string"));
    if (form === "copy-str" || form === "copy-string") return tree.expressions.add(new Adapt(value, form));
    return null;
}
