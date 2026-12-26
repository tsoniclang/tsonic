import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { createList, rowAt, rowCount } from "@platform/list";
import { findUnits, lastUnits, scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { kindString } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Link, Links } from "../../selection/links.js";
import { externalName } from "../../selection/names.js";
import { CallbackInput, callback } from "./callback.js";
import { Binding } from "../../tree/binding.js";
import { placeText } from "../frame/link.js";
import { Adapt, type Expression, Foreign, ForeignName, Launch, Variable } from "../../tree/expression.js";
import { Effects, Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter, Type } from "../../tree/type.js";
import { Forms, contentType, valueType } from "../types/typing.js";
import { children, convert, Side } from "./conversion.js";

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
        const value = argument(tree, forms, variable, links.conversion(link, i), new Side(input.type, type, true));
        if (value === null) return unsupported("RUST", "native input conversion", site);
        argumentsList.append(value);
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return unsupported("RUST", "native result", site);
    const args = tree.expressions.run(argumentsList);
    const place = placeText(program, external.origin);
    const resultForm = links.conversion(link, signature.inputs.count);
    const target = foreignName(tree, forms, id, link.path, resultForm);
    if (target === null) return unsupported("RUST", "native type argument", site);
    const raw = tree.expressions.add(new Foreign(target, args, link.error, place, link.waits));
    const inner = result.inner;
    const payload = link.waits && inner !== null ? tree.types.at(inner) : result;
    const idResult = link.waits ? program.types.argument(signature.result, 0) : signature.result;
    const conversion = resultConversion(resultForm);
    if (conversion === null) return new Refusal("RUST_LINK", "Malformed native field conversion", site);
    const converted = convert(tree, forms, raw, conversion, new Side(idResult, payload, false));
    if (converted === null) return unsupported("RUST", "native result conversion", site);
    let call = converted;
    if (link.waits) {
        const output = program.types.argument(signature.result, 0);
        const release = forms.layout.releasePolicy(output);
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

function argument(tree: mut<Tree>, forms: Forms, value: Id<Expression>, text: string, side: Side): Id<Expression> | null {
    const at = findUnits(text, "(", 0);
    const kind = at === null ? text : sliceUnits(text, 0, at);
    if (kind === null) return null;
    if (kind !== "Fn" && kind !== "FnOnce" && kind !== "FnMut") return convert(tree, forms, value, text, side);
    const items = at === null ? createList<string>() : children(text, at + 1);
    const end = at === null ? null : scalarAt(text, unitLength(text) - 1);
    if (at !== null && (rowCount(items) === 0 || end === null || end !== 41)) return null;
    return callback(tree, forms, side.id, new CallbackInput(value, side.type.name !== "&", items));
}

// Use the closed arguments even when none of the data inputs names T.
function foreignName(tree: mut<Tree>, forms: Forms, id: ExternalId, path: string, result: string): ForeignName | null {
    const actuals = forms.program.rows.externals.at(id).application.actuals;
    let types = new IdList<Type>();
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const actual = forms.program.rows.pool.at(actuals, i);
        const type = forms.program.types.kind(actual).same(kindString)
            ? new Type("String", null, null, null) : valueType(tree, forms, actual);
        if (type === null) return null;
        types.append(tree.types.add(type));
    }
    const run = tree.types.run(types);
    if (result === "constant") return new ForeignName(path, run, "constant");
    const field = result === "field-write" || result === "field-ref" || startsField(result);
    if (!field) return new ForeignName(path, run, "call");
    const at = lastUnits(path, "::");
    const member = at === null ? path : sliceUnits(path, at + 2, unitLength(path));
    if (member === null || member === "" || member === "_" || member === "self" || member === "Self" || member === "super" || member === "crate") return null;
    const read = result === "field-ref" || result === "field-copy(string)";
    return new ForeignName(member, run, result === "field-write" ? "write" : read ? "borrow" : "copy");
}

function startsField(result: string): boolean {
    const at = findUnits(result, "field-copy(", 0);
    return at !== null && at === 0;
}

function resultConversion(result: string): string | null {
    if (result === "field-ref") return "borrow";
    if (result === "field-write" || result === "constant") return "direct";
    if (!startsField(result)) return result;
    const split = children(result, 11);
    if (rowCount(split) !== 1) return null;
    const element = rowAt(split, 0);
    return element === "string" ? "copy-string" : element;
}
