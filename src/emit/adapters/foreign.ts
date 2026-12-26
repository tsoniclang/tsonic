import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Link, Links } from "../../selection/links.js";
import { externalName } from "../../selection/names.js";
import { Binding } from "../../tree/binding.js";
import { placeText } from "../frame/link.js";
import { Adapt, Address, Cast, type Expression, Foreign, Launch, Variable } from "../../tree/expression.js";
import { Effects, Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type Type, Parameter } from "../../tree/type.js";
import { Forms, contentType } from "../types/typing.js";

// One wrapper per closed external function. Callers retain the signature
// verified by the shared compiler even when the Rust function is infallible.
export function foreign(tree: mut<Tree>, forms: Forms, id: ExternalId, links: Links, link: Link): Refusal | null {
    const program: borrow<Program> = forms.program;
    const external = program.rows.externals.at(id);
    const signature = external.signature;
    const site = siteOf(program, external.origin);
    let parameters = new IdList<Parameter>();
    let argumentsList = new IdList<Expression>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "native argument", site);
        if (link.waits && (type.name === "&" || type.name === "&mut")) {
            return new Refusal("RUST_LINK", "A native future cannot retain a borrowed argument", site);
        }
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
    const place = placeText(program, external.origin);
    const raw = tree.expressions.add(new Foreign(link.path, args, link.error, place, link.waits));
    const inner = result.inner;
    const payload = link.waits && inner !== null ? tree.types.at(inner) : result;
    const converted = outgoing(tree, raw, links.conversion(link, signature.inputs.count), payload);
    if (converted === null) return unsupported("RUST", "native result conversion", site);
    let call = converted;
    if (link.waits) {
        const output = program.types.argument(signature.result, 0);
        const release: uint32 = forms.layout.releasing.throws(output) ? 2 : forms.layout.releasing.has(output) ? 1 : 0;
        const future = tree.expressions.add(new Adapt(converted, "future"));
        call = tree.expressions.add(new Launch(future, place, release, false));
    }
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
    if (form === "borrow" && type.name === "*const") return tree.expressions.add(new Adapt(value, form));
    if (form === "mut" && type.name === "*mut") return tree.expressions.add(new Adapt(value, form));
    if ((form === "option(borrow)" || form === "option(copy)") && type.name === "Option") return tree.expressions.add(new Adapt(value, form));
    if (form === "copy") return tree.expressions.add(new Adapt(value, form));
    if (type.name !== "tsonic_runtime::Text") return null;
    if (form === "string") return tree.expressions.add(new Adapt(value, "from-string"));
    if (form === "copy-str" || form === "copy-string" || form === "cow-str") return tree.expressions.add(new Adapt(value, form));
    return null;
}
