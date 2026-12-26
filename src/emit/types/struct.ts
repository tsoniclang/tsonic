import { Graph } from "@base/order/graph";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import { publicWord } from "../../selection/names.js";
import { internal } from "../../selection/diagnostic.js";
import type { Instance } from "@core/bodies/function";
import { localField } from "../../layout/class.js";
import { IdList } from "@base/identity/list";
import { type Cleanup as CleanupRow, type ClassLayout, FieldPart } from "@core/storage/layout";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { moduleName } from "../../selection/modules.js";
import { functionName } from "../../selection/names.js";
import { Cleanup } from "../../tree/item.js";
import { Address, type Expression, Field, Invoke, Receiver } from "../../tree/expression.js";
import { Attempt, Destroy, Evaluate, type Statement } from "../../tree/statement.js";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { siteOf, Refusal } from "@program/targets/refusal";
import { identity, structName } from "../../layout/class.js";
import type { OutputStructs } from "../../selection/structs.js";
import { schedule } from "../releases/step.js";
import { marks } from "../attributes.js";
import { CopyForm, NativeAlias, Struct, StructForm } from "../../tree/item.js";
import { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { arrow } from "./arrow.js";
import { globals } from "../values/constant.js";
import { trait } from "./interface.js";
import { kindRecord, kindInterface, kindCallable, kindMap } from "@types/domains/domains";
import { tagged } from "../../layout/union.js";
import { variant } from "./variant.js";
import { Forms, contentType, nativeArgument } from "./typing.js";

export function emitTypes(program: Program, reach: Reach, forms: Layout, structs: OutputStructs): Tree | Refusal {
    const unavailable = missingHooks(program, reach);
    const typesOf = new Forms(program, forms);
    let tree = new Tree();
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        if (program.types.kind(type).same(kindInterface)) {
            if (!trait(tree, typesOf, type, structs.deliveries)) {
                const view = program.rows.interfaceLayout(type);
                return internal("interface delivery", view === null ? null : siteOf(program, view.origin));
            }
            continue;
        }
        if (program.types.kind(type).same(kindCallable)) {
            if (!arrow(tree, typesOf, type)) return internal("function signature", null);
            continue;
        }
        if (program.types.kind(type).same(kindMap)) {
            continue;
        }
        if (tagged(program, type)) {
            if (!variant(tree, program, type, forms, unavailable)) return internal("union payload", null);
            continue;
        }
        const layout: borrow<ClassLayout | null> = program.rows.classLayout(type);
        const site = layout === null ? null : siteOf(program, layout.origin);
        const path = structs.path(i);
        if (path !== "") {
            let args = new IdList<Type>();
            for (let j: uint32 = 0; j < program.types.argumentCount(type); j += 1) {
                const arg = nativeArgument(tree, typesOf, program.types.argument(type, j));
                if (arg === null) return internal("native class type argument", site);
                args.append(tree.types.add(arg));
            }
            const run = tree.types.run(args);
            tree.items.add(new NativeAlias(structName(type), path, run));
            continue;
        }
        const method = releaseMethod(tree, program, forms, unavailable, type);
        if (is<Refusal>(method)) return method;
        const fields = program.rows.fieldsOf(type);
        if (fields === null) return internal("aggregate layout", site);
        let types = new IdList<Type>();
        const access = i < structs.exposed && program.types.kind(type).same(kindRecord) &&
            !forms.releasing.has(type) && !forms.carriesLoan(type) ? tree.getters.count() : null;
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = program.rows.fields.at(program.rows.pool.at(fields, j));
            if (access !== null) tree.getters.add(publicWord(field.name));
            const form = contentType(tree, typesOf, field.type, field.content, false);
            if (form === null) return internal("field type", site);
            types.append(tree.types.add(form));
        }
        const run = tree.types.run(types);
        const attributes = layout === null ? null : marks(tree, program, forms, layout.origin, type);
        tree.items.add(new Struct(structName(type), run, new StructForm(new CopyForm(program.copies(type), forms.bitwise(type)), identity(program, type), access), method, attributes));
    }
    const reason = globals(tree, typesOf, reach);
    if (reason !== null) return reason;
    return move(tree);
}

// Cleanup order belongs to Program. Only the representation of each call is target-specific.
function releaseMethod(tree: mut<Tree>, program: Program, layout: Layout, unavailable: Uint32Vector, type: TypeId): Cleanup | Refusal | null {
    if (!layout.releasing.has(type) || unavailable.at(type.position) !== 0) return null;
    const cleanup: borrow<CleanupRow | null> = program.rows.cleanup(type);
    if (cleanup === null && layout.releasing.group(type) === null) return null;
    const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
    const site = row === null ? null : siteOf(program, row.origin);
    const recursive = layout.releasing.group(type) !== null;
    let body = new IdList<Statement>();
    const receiver = tree.expressions.add(new Receiver(recursive));
    const hook = cleanup === null ? null : cleanup.hook;
    if (hook !== null) {
        const instance: borrow<Instance> = program.rows.instances.at(hook);
        let inputs = new IdList<Expression>();
        inputs.append(tree.expressions.add(new Address(receiver, true, true)));
        const run = tree.expressions.run(inputs);
        const call = tree.expressions.add(new Invoke(moduleName(instance.module), functionName(hook), run, false, false));
        body.append(tree.addStatement(instance.code.facts.fails ? new Attempt(call, true) : new Evaluate(call)));
    }
    if (recursive) {
        if (!schedule(tree, program, layout.releasing, type, body)) return internal("recursive field release", site);
        return new Cleanup(tree.block(body), layout.releasing.throws(type), true);
    }
    if (cleanup === null) return null;
    for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
        const part = program.rows.parts.at(program.rows.pool.at(cleanup.parts, i));
        if (!is<FieldPart>(part)) return internal("the struct field cleanup invariant", site);
        if (!layout.releasing.has(part.type)) continue;
        const value = tree.expressions.add(new Field(receiver, localField(part.position)));
        body.append(tree.addStatement(layout.releasing.throws(part.type) ? new Attempt(value, false) : new Destroy(value, false)));
    }
    return new Cleanup(tree.block(body), layout.releasing.throws(type), false);
}

// A borrowed handle can expose a layout without selecting its destructor.
// A field release needs its child's implementation. Union arms are conditional
// and are checked individually when constructing the variant table.
function missingHooks(program: Program, reach: Reach): Uint32Vector {
    let missing = zeros(program.types.count());
    let owners = new Graph(program.types.count());
    for (let i: uint32 = 0; i < program.rows.cleanups.count(); i += 1) {
        const cleanup = program.rows.cleanups.at(new Id<CleanupRow>(i));
        const hook = cleanup.hook;
        if (hook !== null && reach.instances.at(hook.position) === 0) missing.replace(cleanup.type.position, 1);
        for (let j: uint32 = 0; j < cleanup.parts.count; j += 1) {
            const part = program.rows.parts.at(program.rows.pool.at(cleanup.parts, j));
            if (is<FieldPart>(part)) owners.connect(part.type.position, cleanup.type.position);
        }
    }
    owners.spread(missing);
    return move(missing);
}
