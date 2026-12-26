import { internal } from "../../selection/diagnostic.js";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { findUnits, lastUnits, sliceUnits, unitLength } from "@platform/strings";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Link, Links } from "../../selection/links.js";
import { externalName } from "../../selection/names.js";
import { Binding } from "../../tree/binding.js";
import { placeText } from "../frame/link.js";
import { Adapt, type Expression, Foreign, ForeignName, Launch, NativeResult, Variable } from "../../tree/expression.js";
import { Effects, Routine } from "../../tree/routine.js";
import { Declare, Assign, Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter, Type } from "../../tree/type.js";
import { Forms, contentType, nativeArgument } from "../types/typing.js";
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
        if (type === null) return internal("native argument", site);
        const name = tree.bindings.add(new Binding(0, null, false, null));
        parameters.append(tree.parameters.add(new Parameter(name, type)));
        const variable = tree.expressions.add(new Variable(name));
        const value = convert(tree, forms, variable, links.conversion(link, i), new Side(input.type, type, true, !origin(program, id, i)));
        if (value === null) return new Refusal("RUST_LINK", "Input conversion does not match the declared Rust parameter", site);
        argumentsList.append(value);
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return internal("native result", site);
    const args = tree.expressions.run(argumentsList);
    const place = placeText(program, external.origin);
    const resultForm = links.conversion(link, signature.inputs.count);
    const target = foreignName(tree, forms, id, link.path, resultForm);
    if (target === null) return internal("native type argument", site);
    let rows = new IdList<Statement>();
    const native = tree.expressions.add(new Foreign(target, args));
    let value = tree.expressions.add(new NativeResult(native, link.error, place, false));
    // Finish the call and end input loans before moving the future into the task.
    if (link.waits) {
        const slot = tree.bindings.add(new Binding(0, null, false, null));
        const parameter = new Parameter(slot, new Type("_", null, null, null));
        rows.append(tree.addStatement(new Declare(parameter)));
        rows.append(tree.addStatement(new Assign(slot, value)));
        value = tree.expressions.add(new Variable(slot));
    }
    const completion = link.completion;
    const raw = completion === null ? value : tree.expressions.add(new NativeResult(value, completion, place, true));
    const inner = result.inner;
    const payload = link.waits && inner !== null ? tree.types.at(inner) : result;
    const idResult = link.waits ? program.types.argument(signature.result, 0) : signature.result;
    const conversion = resultConversion(resultForm);
    if (conversion === null) return new Refusal("RUST_LINK", "Malformed native field conversion", site);
    const converted = convert(tree, forms, raw, conversion, new Side(idResult, payload, false, true));
    if (converted === null) return new Refusal("RUST_LINK", "Result conversion does not match the declared Rust return type", site);
    let call = converted;
    if (link.waits) {
        const output = program.types.argument(signature.result, 0);
        const release = forms.layout.releasePolicy(output);
        const future = tree.expressions.add(new Adapt(converted, "future"));
        call = tree.expressions.add(new Launch(future, place, release, false));
    }
    const fails = external.rules.effects.mayFail;
    rows.append(tree.addStatement(new Return(call, fails, false)));
    const body = tree.block(rows);
    const inputs = tree.parameters.run(parameters);
    tree.items.add(new Routine(externalName(id), inputs, result, body, new Effects(fails, false, false, null, false)));
    return null;
}

// Use the closed arguments even when none of the data inputs names T.
function foreignName(tree: mut<Tree>, forms: Forms, id: ExternalId, path: string, result: string): ForeignName | null {
    const actuals = forms.program.rows.externals.at(id).application.actuals;
    let types = new IdList<Type>();
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const actual = forms.program.rows.pool.at(actuals, i);
        const type = nativeArgument(tree, forms, actual);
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

function origin(program: Program, id: ExternalId, index: uint32): boolean {
    const signature = program.rows.externals.at(id).signature;
    const origins = program.types.binding(signature.origins);
    const offset: uint32 = signature.receiver ? 1 : 0;
    for (let j: uint32 = 0; j < origins.count(); j += 1) {
        const parameter = origins.at(j).parameter;
        const source: uint32 = parameter === null ? 0 : parameter + offset;
        if (source === index) return true;
    }
    return false;
}
