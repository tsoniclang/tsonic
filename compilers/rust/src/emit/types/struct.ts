import { callerArgument, bodyExecutor } from "../../machine/driver.js";
import { packing } from "./packing.js";
import { publicWord } from "../../selection/names.js";
import { internal } from "../../selection/diagnostic.js";
import { IdList } from "@base/identity/list";
import { Cleanup as CleanupRow, type ClassLayout } from "@core/storage/layout";
import type { ThreadPromise } from "@types/formation/bounds";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Cleanup, NativeDrop, Descent } from "../../tree/item.js";
import { Address, type Expression, Invoke, Receiver } from "../../tree/expression.js";
import { Attempt, Evaluate, type Statement } from "../../tree/statement.js";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { siteOf, Refusal } from "@program/targets/refusal";
import { fieldName, identity } from "../../layout/class.js";
import type { OutputStructs } from "../../selection/structs.js";
import { descendingField, schedule } from "../releases/step.js";
import { marks } from "../attributes.js";
import { sendable, shareable, type ThreadCapability } from "@names/declarations/standard";
import { ThreadBound, CopyForm, NativeAlias, Struct, StructForm } from "../../tree/item.js";
import { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { arrow } from "./arrow.js";
import { globals } from "../values/constant.js";
import { trait } from "./interface.js";
import { kindRecord, kindInterface, kindCallable, kindMap, kindList } from "@types/domains/domains";
import { tagged } from "../../layout/union.js";
import { variant } from "./variant.js";
import { Forms, valueType, contentType, nativeArgument } from "./typing.js";

function ioType(layout: ClassLayout): boolean {
    const role = layout.form.runtime ?? "";
    return role === "io.endpoint" || role === "io.lease";
}

function promise(tree: mut<Tree>, forms: Forms, type: TypeId, row: mut<Struct>, capability: ThreadCapability): boolean {
    const program: borrow<Program> = forms.program;
    const claim: borrow<ThreadPromise | null> = program.threadPromise(type, capability);
    if (claim === null || !(capability.send ? program.sendable(type) : program.shareable(type))) {
        return true;
    }
    let bounds = new IdList<ThreadBound>();
    for (let i: uint32 = 0; i < claim.count(); i += 1) {
        const actual = valueType(tree, forms, program.types.argument(type, claim.parameter(i)));
        if (actual === null) {
            return false;
        }
        bounds.append(tree.predicates.add(new ThreadBound(actual, claim.capability(i).send)));
    }
    const predicates = tree.predicates.run(bounds);
    if (capability.send) {
        row.send = predicates;
    } else {
        row.sync = predicates;
    }
    return true;
}

export function emitTypes(program: Program, forms: Layout, structs: OutputStructs): Tree | Refusal {
    let tree = new Tree();
    tree.application = forms.application;
    const reason = declarations(tree, program, forms, structs);
    return reason === null ? move(tree) : reason;
}

function declarations(tree: mut<Tree>, program: Program, forms: Layout, structs: OutputStructs): Refusal | null {
    const typesOf = new Forms(program, forms);
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        if (program.types.kind(type).same(kindInterface)) {
            if (!trait(tree, typesOf, type, structs.deliveries)) {
                const view = program.interfaceLayout(type);
                return internal("interface delivery", view === null ? null : siteOf(program, view.origin));
            }
            continue;
        }
        if (program.types.kind(type).same(kindCallable)) {
            if (!arrow(tree, typesOf, type)) {
                return internal("function signature", null);
            }
            continue;
        }
        if (program.types.kind(type).same(kindMap)) {
            continue;
        }
        if (tagged(program, type)) {
            if (!variant(tree, program, type, forms)) {
                return internal("union payload", null);
            }
            continue;
        }
        const layout: borrow<ClassLayout | null> = program.classLayout(type);
        const site = layout === null ? null : siteOf(program, layout.origin);
        const path = structs.path(i);
        if (path !== "") {
            if (program.packed(type) !== null) {
                return new Refusal(
                    "RUST_ATTRIBUTE",
                    "A native alias needs matching field offsets and array stride for the packed class.",
                    site,
                );
            }
            if (layout !== null && ioType(layout)) {
                tree.endpoints = true;
            }
            const thread = layout !== null && (layout.form.runtime ?? "") === "thread.handle";
            let args = new IdList<Type>();
            for (let j: uint32 = 0; j < program.types.argumentCount(type); j += 1) {
                const parameter = program.types.argument(type, j);
                const arg = thread ? threadResult(tree, typesOf, parameter) : nativeArgument(tree, typesOf, parameter);
                if (arg === null) {
                    return internal("native class type argument", site);
                }
                args.append(tree.types.add(arg));
            }
            let alias = new NativeAlias(forms.structs.name(type), path, tree.types.run(args));
            alias.scoped = forms.environments.group(type);
            tree.items.add(alias);
            continue;
        }
        const problem = structure(tree, typesOf, type, i < structs.exposed);
        if (problem !== null) {
            return problem;
        }
    }
    return globals(tree, typesOf);
}

function structure(tree: mut<Tree>, typesOf: Forms, type: TypeId, exposed: boolean): Refusal | null {
    const program: borrow<Program> = typesOf.program;
    const forms: borrow<Layout> = typesOf.layout;
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    const site = layout === null ? null : siteOf(program, layout.origin);
    const method = releaseMethod(tree, program, forms, type);
    if (is<Refusal>(method)) {
        return method;
    }
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return internal("aggregate layout", site);
    }
    let types = new IdList<Type>();
    const access =
        exposed && program.types.kind(type).same(kindRecord) && !forms.releasing.has(type) && !forms.carriesLoan(type)
            ? tree.getters.count()
            : null;
    for (let j: uint32 = 0; j < fields.count; j += 1) {
        const field = program.field(program.at(fields, j));
        tree.fields.add(fieldName(program, forms.fields, type, j));
        if (access !== null) {
            tree.getters.add(publicWord(field.name));
        }
        const form = contentType(tree, typesOf, field.type, field.content, false);
        if (form === null) {
            return internal("field type", site);
        }
        types.append(tree.types.add(form));
    }
    const run = tree.types.run(types);
    const attributes = layout === null ? null : marks(tree, program, forms, layout.origin, type);
    const copies = new CopyForm(program.copies(type), forms.bitwise(type));
    const form = new StructForm(
        copies,
        identity(program, type),
        access,
        forms.selection.contents.finish(type),
        tree.fields.count() - fields.count,
    );
    let row = new Struct(forms.structs.name(type), run, form, method, attributes);
    const problem = packing(tree, program, type, row);
    if (problem !== null) {
        return problem;
    }
    if (!promise(tree, typesOf, type, row, sendable) || !promise(tree, typesOf, type, row, shareable)) {
        return internal("thread promise argument", site);
    }
    tree.items.add(row);
    return null;
}

function threadResult(tree: mut<Tree>, forms: Forms, parameter: TypeId): Type | null {
    const value = valueType(tree, forms, parameter);
    if (value === null) {
        return null;
    }
    const payload = tree.types.add(value);
    const owner = tree.types.add(new Type("tsonic_runtime::Owned", payload, null, null));
    const failure = tree.types.add(new Type("tsonic_runtime::Failure", null, null, null));
    return new Type("Result", owner, null, failure);
}

// Cleanup order belongs to Program. Only the representation of each call is target-specific.
function releaseMethod(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    type: TypeId,
): Cleanup | NativeDrop | Descent | Refusal | null {
    if (!layout.ends(type)) {
        return null;
    }
    const cleanup = program.cleanup(type);
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    const site = row === null ? null : siteOf(program, row.origin);
    const recursive = layout.releasing.group(type) !== null;
    const executor = layout.releaseExecutor(type);
    const descend = recursive ? descendingField(program, layout, type) : null;
    let body = new IdList<Statement>();
    const hook = is<CleanupRow>(cleanup) ? cleanup.hook : null;
    if (hook !== null) {
        const receiver = tree.expressions.add(new Receiver(recursive && descend === null));
        let inputs = new IdList<Expression>();
        const native = layout.drops(program, type);
        inputs.append(native ? receiver : tree.expressions.add(new Address(receiver, true, true)));
        const target = layout.selection.bodies.instance(hook);
        if (bodyExecutor(layout.selection, target)) {
            if (executor === null) {
                return internal("release executor", site);
            }
            callerArgument(tree, inputs);
        }
        const run = tree.expressions.run(inputs);
        const call = tree.expressions.add(new Invoke(layout.routines.at(hook), run, false, false));
        body.append(
            tree.addStatement(
                layout.selection.failures.body(target) ? new Attempt(call, true, false) : new Evaluate(call),
            ),
        );
        if (native) {
            return new NativeDrop(tree.block(body));
        }
    }
    if (descend !== null) {
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return internal("recursive field", site);
        }
        const field = program.field(program.at(fields, descend));
        const children = program.types.kind(field.type).same(kindList);
        return new Descent(
            fieldName(program, layout.fields, type, descend),
            children,
            tree.block(body),
            layout.releasing.throws(type),
            executor,
        );
    }
    if (!schedule(tree, program, layout, type, body)) {
        return internal("struct field release", site);
    }
    return new Cleanup(tree.block(body), layout.releasing.throws(type), recursive, hook !== null, executor);
}
