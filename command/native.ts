import { FieldChecks } from "./fields";
import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
import type { Slot } from "@core/storage/slot";
import type { Body } from "@core/bodies/body";
import { BodyList } from "@program/rows/body-list";
import { fieldAt, opaqueValue } from "../src/layout/class";
import type { TypeId } from "@types/rows/type-rows";
import type { ModuleId } from "@source/project";
import type { External, Module } from "@program/rows/boundary";
import type { Providers } from "./providers";
import { isFile } from "@command/package/sources";
import type { Output } from "@command/output/output";
import type { Plan } from "@command/project/plan";
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { rowAt } from "@platform/list";
import type { Library } from "../libraries/describe";
import { tupleFields } from "../libraries/forms";
import type { Item, Link } from "../libraries/links";
import { className } from "../src/layout/platform";
import { qualified, sourceMember, supply, Supplier, type OutputNames } from "../src/selection/names";
import type { Selection } from "../src/selection/modules";

function describe(row: Item, names: mut<OutputNames>, known: mut<Set<string>>): void {
    if (row.type) {
        names.declarations.set(row.id, row.link.owner);
        return;
    }
    if (row.link.sites !== 0 || !known.add(row.id)) return;
    const link: borrow<Link> = row.link;
    const property = link.access === "read" || link.access === "write";
    const array = link.result.startsWith("array:");
    const create = link.name === ".ctor";
    const member = property ? row.name : link.name;
    const name = create ? "" : qualified(member);
    const supported = name !== null && (array || create || link.method !== 0 || link.field !== 0);
    let supplier = new Supplier(row.id, name ?? "", link.assembly, link.signature, supported);
    supplier.instance = link.instance;
    supplier.exclusive = link.exclusive;
    if (link.result.startsWith("tuple(") && link.outputs.count === 0) supplier.tuple = tupleFields();
    supplier.owner = link.owner;
    supplier.omitted = link.defaults;
    supplier.access = array ? link.result : create ? "constructor" : link.access;
    for (const output of link.outputs) supplier.outputs.add(output);
    for (let i: uint32 = 0; i < link.conversions.count; i += 1) {
        if (link.conversions[i].startsWith("out:")) supplier.positions.add(i);
    }
    names.suppliers.add(move(supplier));
}

export function metadata(modules: Library[], names: mut<OutputNames>): void {
    let known = new Set<string>();
    for (const module of modules) {
        for (const row of module.items) describe(row, names, known);
        for (const row of module.references) describe(row, names, known);
    }
}

export class NativeFiles {
    readonly plan: borrow<Plan, plan>;
    readonly selection: borrow<Selection, selection>;
    constructor(plan: Plan, selection: Selection) {
        this.plan = plan;
        this.selection = selection;
    }
}

// A provider type can be the only use of its module. Follow the closed
// signature rather than relying on another reachable call to bind its file.
function typeModules(program: Program, row: External, checks: mut<FieldChecks>): ModuleId[] {
    let todo: TypeId[] = [row.signature.result];
    const owner = row.application.owner;
    if (owner !== null) {
        todo.add(owner);
        checks.named.add(owner.position);
    }
    const inputs = row.signature.inputs;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        todo.add(program.rows.inputs.at(program.rows.pool.at(inputs, i)).type);
    }
    let result: ModuleId[] = [];
    for (const type of linkedTypes(program, move(todo))) {
        const layout: borrow<ClassLayout | null> = program.rows.classLayout(type);
        if (layout === null) continue;
        result.add(program.site(layout.origin).module);
        checks.types.add(type);
    }
    return move(result);
}

function linkedTypes(program: Program, todo: owned<TypeId[]>): TypeId[] {
    let result: TypeId[] = [];
    let seen = new Set<uint32>();
    for (let i: uint32 = 0; i < todo.count; i += 1) {
        const type = todo[i];
        if (!seen.add(type.position)) continue;
        const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
        if (row !== null && row.form.external !== null) result.add(type);
        const fields = program.rows.fieldsOf(type);
        if (fields !== null) {
            for (let j: uint32 = 0; j < fields.count; j += 1) todo.add(fieldAt(program, type, j).type);
        }
        if (program.types.applied(type)) {
            for (let j: uint32 = 0; j < program.types.argumentCount(type); j += 1) todo.add(program.types.argument(type, j));
        }
        for (let j: uint32 = 0; j < program.types.memberCount(type); j += 1) todo.add(program.types.member(type, j));
    }
    return move(result);
}

// A body may mention a native value without invoking a single supplier.
// Follow the same slots and results that reserveModule selects.
function bodyValues(program: Program, selection: Selection): TypeId[] {
    let needed = false;
    for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
        if (opaqueValue(program, program.rows.classes.at(new Id<ClassLayout>(i)).type)) {
            needed = true;
            break;
        }
    }
    let values: TypeId[] = [];
    if (!needed) return move(values);
    let seen = new Set<uint32>();
    let todo: TypeId[] = [];
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < selection.reach.bodies.count(); i += 1) {
        const body: borrow<Body> = bodies.code(program, selection.reach.bodies.at(i)).body;
        const result = body.result;
        if (result !== null && seen.add(result.type.position)) todo.add(result.type);
        for (let n: uint32 = 0; n < body.rows.slots.count(); n += 1) {
            const type = body.rows.slots.at(new Id<Slot>(n)).type;
            if (seen.add(type.position)) todo.add(type);
        }
    }
    for (const type of linkedTypes(program, move(todo))) {
        if (opaqueValue(program, type)) values.add(type);
    }
    return move(values);
}

class SourceFile implements ImplicitlyCopyable {
    readonly owner: string;
    readonly path: string;
    readonly space: string;
    constructor(owner: string, path: string, space: string) { this.owner = owner; this.path = path; this.space = space; }
}

function bindFile(plan: Plan, providers: mut<Providers>, module: Module, member: string, output: mut<Output>): SourceFile {
    const path = plan.native(module.packageInstance, module.name);
    if (path === null || !isFile(path)) throw new Error(`Missing native source ${path ?? module.name} for ${member}.`);
    const space = module.packageInstance !== "project" ? providers.use(plan.folder, path, output) :
        plan.entries.count === 0 ? "" : providers.root(plan.folder, path, output);
    const stem = module.name.slice(module.name.start, module.name.findLast(".ts") ?? module.name.end);
    const bound = providers.sources.bind(space, className(stem), path, member);
    output.uses(path);
    return new SourceFile("global::" + (space.isEmpty ? "" : space + ".") + bound.owner, path, space);
}

export function local(program: Program, files: NativeFiles, providers: mut<Providers>, names: mut<OutputNames>, output: mut<Output>): FieldChecks | null {
    let checks = new FieldChecks();
    const selection: borrow<Selection> = files.selection;
    const plan: borrow<Plan> = files.plan;
    let known = new Set<string>();
    for (let i: uint32 = 0; i < selection.reach.externals.count(); i += 1) {
        const row = program.rows.externals.at(selection.reach.externals.at(i));
        if (row.rules.described || !known.add(row.rules.id)) continue;
        const at = siteOf(program, rowAt(selection.reach.origins, i));
        try {
            const module = program.rows.modules.at(row.module);
            const member = sourceMember(program, row, row.name);
            const bound = bindFile(plan, providers, module, member, output);
            supply(names, row, bound.owner, bound.path, member);
            checks.file(bound.path, bound.space, siteOf(program, row.origin));
            for (const id of typeModules(program, row, checks)) {
                if (names.owners.get(id.position) !== null) continue;
                const typeFile = bindFile(plan, providers, program.rows.modules.at(id), row.name, output);
                checks.file(typeFile.path, typeFile.space, siteOf(program, row.origin));
                names.owners.set(id.position, typeFile.owner);
            }
        } catch (error) {
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
            return null;
        }
    }
    for (const type of bodyValues(program, selection)) {
        const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
        if (row === null) continue;
        checks.types.add(type);
        const id = program.site(row.origin).module;
        if (names.owners.has(id.position)) continue;
        try {
            const bound = bindFile(plan, providers, program.rows.modules.at(id), row.name, output);
            checks.file(bound.path, bound.space, siteOf(program, row.origin));
            names.owners.set(id.position, bound.owner);
        } catch (error) {
            const at = siteOf(program, row.origin);
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
            return null;
        }
    }
    if (providers.evaluations.count > 1 || selection.reach.externals.count() !== 0) {
        try { providers.dependencies(output); }
        catch (error) { output.refuse("CSHARP_LINK", error.message); return null; }
    }
    checks.include(providers.compile, plan.output, output);
    return move(checks);
}
