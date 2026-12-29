import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
import type { Origin } from "@core/storage/origin";
import { type borrow, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import { Refusal, siteOf } from "@program/targets/refusal";
import { boundReceiver } from "@source/external";
import {
    kindCallable,
    kindList,
    kindStaticValue,
    kindString,
    kindUnion,
    numeric,
    produces,
} from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { categoryOwner } from "@source/facts";
import { nativeCount, typeName } from "../layout/shape.js";
import { scalar, scalarUnion } from "../layout/union.js";
import { concat } from "../platform/format.js";
import { RuntimeName } from "../runtime/catalog.js";
import { argument, type SuppliedLinks, type TypeBound } from "./links.js";

// A declaration can be used at a number of types. Report the call that selected this instance.
function useOf(program: Program, order: OutputOrder, row: ClassLayout): Origin {
    for (let i: uint32 = 0; i < order.externals.count(); i += 1) {
        const site = program.external(order.externals.at(i));
        const owner = site.application.owner;
        if ((owner !== null && row.type.same(owner)) || row.type.same(site.signature.result)) {
            return rowAt(order.origins, i);
        }
    }
    return row.origin;
}

function shown(program: Program, type: TypeId): string {
    const row = program.classLayout(type);
    if (row !== null) {
        return row.name;
    }
    const kind = program.types.kind(type);
    if (kind.same(kindList)) {
        return concat(shown(program, program.types.argument(type, 0)), "[]");
    }
    if (kind.same(kindCallable)) {
        return "a function";
    }
    if (kind.same(kindUnion)) {
        return "a union";
    }
    if (produces(kind)) {
        return "a task or sequence";
    }
    const name = typeName(program, type);
    if (name === null) {
        return "a type of the program";
    }
    if (is<RuntimeName>(name)) {
        return name.name;
    }
    return name.name;
}

// Traits of the representation that crosses the native boundary. A loan of a value does not give it a destructor.
function satisfies(program: Program, layout: Layout, type: TypeId, trait: string, links: SuppliedLinks): boolean {
    if (program.types.kind(type).same(kindStaticValue)) {
        return trait === "Int" && nativeCount(program, type) !== null;
    }
    if (trait === "Movable" || trait === "AnyType") {
        return true;
    }
    if (trait === "Deinitable") {
        return !layout.releasing.requiresPlan(type);
    }
    const kind = program.types.kind(type);
    const row = program.classLayout(type);
    const external = row === null ? null : row.form.external;
    if (external !== null && links.conforms(external, trait)) {
        return true;
    }
    if (trait === "DType") {
        return numeric(kind) !== null;
    }
    const number = scalar(kind);
    const plain = number || kind.same(kindString);
    if (trait === "Copyable") {
        return plain || program.implicit(type) || layout.bits.has(type);
    }
    if (trait === "ImplicitlyCopyable") {
        return plain || scalarUnion(program, type);
    }
    if (trait === "TrivialRegisterPassable") {
        return number;
    }
    if (trait === "Identifiable") {
        return row !== null && external !== null && row.form.compares;
    }
    return plain && (trait === "Equatable" || trait === "Hashable" || trait === "Stringable" || trait === "Writable");
}

function missing(program: Program, layout: Layout, row: ClassLayout, id: string, links: SuppliedLinks): string | null {
    const count = program.types.argumentCount(row.type);
    const category = row.form.category;
    const automatic = category !== null && category.same(categoryOwner);
    for (let i: uint32 = 0; automatic && i < count; i += 1) {
        const storage = program.types.hiddenArgument(row.type, i);
        const type = program.types.argument(row.type, i);
        if (storage !== null && storage.stored() && layout.releasing.requiresPlan(type)) {
            return concat(
                concat(row.name, " cannot hold "),
                concat(shown(program, type), " with a planned release. Keep the owner in Tsonic"),
            );
        }
    }
    for (let i: uint32 = 0; i < rowCount(links.required); i += 1) {
        const bound: borrow<TypeBound> = rowAt(links.required, i);
        if (!is<string>(bound.id) || bound.id !== id) {
            continue;
        }
        if (bound.position >= count) {
            return concat(row.name, " has no such parameter");
        }
        const type = program.types.argument(row.type, bound.position);
        if (!satisfies(program, layout, type, bound.trait, links)) {
            return concat(concat(row.name, " requires "), concat(bound.trait, concat(" for ", shown(program, type))));
        }
    }
    return null;
}

// The pool can dispose of an order before run. The receiver can also close before delivery.
function workerProblem(program: Program, layout: Layout, site: External): string | null {
    const signature = site.signature;
    const result = signature.receiver ? signature.result : program.types.argument(signature.result, 0);
    if (layout.releasing.requiresPlan(result) && (layout.releasing.throws(result) || layout.releaseLooped(result))) {
        return "An undelivered worker result needs an independent nonthrowing end";
    }
    for (let i: uint32 = signature.receiver ? 1 : 0; i < signature.inputs.count; i += 1) {
        const type = program.input(program.at(signature.inputs, i)).type;
        if (layout.releasing.requiresPlan(type) && (layout.releasing.throws(type) || layout.releaseLooped(type))) {
            return "A cancelled worker order needs an independent nonthrowing end";
        }
    }
    return null;
}

function functionProblem(
    program: Program,
    layout: Layout,
    position: uint32,
    site: External,
    links: SuppliedLinks,
): string | null {
    if (site.signature.receiver && site.signature.inputs.count === 2) {
        const grant = site.rules.input(1).bound;
        if (grant !== null && grant.same(boundReceiver)) {
            return workerProblem(program, layout, site);
        }
    }
    for (let i: uint32 = 0; i < rowCount(links.required); i += 1) {
        const bound: borrow<TypeBound> = rowAt(links.required, i);
        if (!is<uint32>(bound.id) || bound.id !== position) {
            continue;
        }
        const type = argument(program, site, bound);
        if (type === null) {
            return concat(site.name, " has no such parameter");
        }
        if (!satisfies(program, layout, type, bound.trait, links)) {
            return concat(concat(site.name, " requires "), concat(bound.trait, concat(" for ", shown(program, type))));
        }
    }
    return null;
}

export function checkArguments(
    program: Program,
    layout: Layout,
    order: OutputOrder,
    links: SuppliedLinks,
): Refusal | null {
    const unresolved = layout.environments.unresolvedJob;
    if (unresolved !== null) {
        return new Refusal(
            "MOJO_LINK",
            "A scoped job needs all supplying functions at its handoff",
            siteOf(program, unresolved),
        );
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const row: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(i));
        if (row === null) {
            continue;
        }
        const id = row.form.external;
        if (id === null || program.types.argumentCount(row.type) === 0) {
            continue;
        }
        const problem = missing(program, layout, row, id, links);
        if (problem !== null) {
            return new Refusal("MOJO_LINK", problem, siteOf(program, useOf(program, order, row)));
        }
    }
    for (let i: uint32 = 0; i < order.externals.count(); i += 1) {
        const id = order.externals.at(i);
        const problem = functionProblem(program, layout, id.position, program.external(id), links);
        if (problem !== null) {
            return new Refusal("MOJO_LINK", problem, siteOf(program, rowAt(order.origins, i)));
        }
    }
    return null;
}
