import type { Families } from "../../layout/definitions.js";
import { structParameters, fieldStorage } from "./generic.js";
import { applyEnd } from "./release.js";
import { definitionHome, type OutputModules } from "../../selection/modules.js";
import type { Run } from "../../tree/run.js";
import { decimal } from "../../platform/format.js";
import { rowAt, rowCount } from "@platform/list";
import { environment } from "./environment.js";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import type { ClosureKey } from "@core/storage/key";
import { bodyExecutor, callerArgument } from "../../layout/driver.js";
import { packing } from "./packing.js";
import { RustNames, typeWord, fieldParameter, getterName } from "../../selection/names.js";
import { internal } from "../../selection/diagnostic.js";
import { IdList } from "@base/identity/list";
import { type ClassLayout, Cleanup as CleanupRow } from "@core/storage/layout";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import {
    Cleanup,
    CopyForm,
    Descent,
    FieldWord,
    NativeAlias,
    NativeDrop,
    Struct,
    TypeEnd,
    StructForm,
} from "../../tree/item.js";
import { Address, CurrentOwner, type Expression, Invoke, Receiver } from "../../tree/expression.js";
import { Attempt, Destroy, Evaluate, type Statement } from "../../tree/statement.js";
import { Error, type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { fieldName, needsStride } from "../../layout/class.js";
import type { OutputStructs } from "../../selection/structs.js";
import { schedule } from "../releases/step.js";
import { marks } from "../attributes.js";
import { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { arrow } from "./arrow.js";
import { globals } from "../values/constant.js";
import { staticTraits, trait } from "./interface.js";
import { kindCallable, kindInterface, kindList, kindRecord } from "@types/domains/domains";
import { tagged, readRecord } from "../../layout/union.js";
import { variant } from "./variant.js";
import { Forms, nativeArgument, rustPath, valueType } from "./typing.js";
import { threadPromises } from "./promise.js";

function readName(forms: Forms, type: TypeId, index: uint32): string {
    const family = forms.layout.families.source.record(type);
    if (family === null) {
        throw new Error("Missing declaration of a record of reads");
    }
    const pattern = family.pattern;
    const field = forms.program.types.argument(pattern, index);
    for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
        const slot = rowAt(family.parameters, i);
        const name = slot.name;
        if (name === null || !field.same(slot.type)) {
            continue;
        }
        let unique = true;
        for (let j: uint32 = 0; j < forms.program.types.argumentCount(pattern); j += 1) {
            if (j !== index && forms.program.types.argument(pattern, j).same(field)) {
                unique = false;
            }
        }
        if (unique) {
            return name;
        }
    }
    return typeWord(forms.program.types.fieldName(pattern, index), true);
}

function readParameters(tree: mut<Tree>, forms: Forms, type: TypeId): Run<Type> {
    let names = new RustNames();
    let parameters = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(type); i += 1) {
        const word = names.styled("", decimal(i), readName(forms, type, i), "_");
        parameters.append(tree.types.add(new Type(word, null, null, null)));
    }
    return tree.types.run(parameters);
}

export function emitTypes(
    program: Program,
    forms: mut<Layout>,
    structs: OutputStructs,
    modules: mut<OutputModules>,
): Tree | Refusal {
    let tree = new Tree();
    const reason = declarations(tree, program, forms, structs, modules);
    if (reason !== null) {
        return reason;
    }
    const failed = globals(tree, program, forms, modules);
    return failed === null ? move(tree) : failed;
}

export function emitArrows(tree: mut<Tree>, program: Program, forms: Layout, structs: OutputStructs): Refusal | null {
    const typesOf = new Forms(program, forms);
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        if (program.types.kind(type).same(kindCallable) && !arrow(tree, typesOf, type, i < structs.exposed)) {
            return internal("function signature", null);
        }
    }
    return null;
}

function foreignEnds(tree: mut<Tree>, forms: Forms): boolean {
    const foreign: borrow<PairIndex> = forms.layout.families.bounds.foreign;
    const native: borrow<PairIndex> = forms.layout.families.bounds.nativeRoutes;
    let declared = new PairIndex();
    for (let i: uint32 = 0; i < foreign.count(); i += 1) {
        const subject = valueType(tree, forms, new Id<TypeRow>(foreign.leftAt(i)));
        if (subject === null) {
            return false;
        }
        const cleanup = supplyEnd(tree, foreign.rightAt(i) === 2, false);
        let end = new TypeEnd(forms.layout.structs.endMarker, 0, null, cleanup);
        end.witness = forms.layout.structs.endMarker;
        end.introduce = i === 0;
        end.foreign = subject;
        const action = foreign.rightAt(i);
        end.route = action === 2 ? forms.layout.structs.tryEndRoute : forms.layout.structs.endRoute;
        end.introduceRoute = declared.insert(action, 0, 1) === null;
        if (end.introduceRoute) {
            let leaves = new IdList<Type>();
            for (let j: uint32 = 0; j < native.count(); j += 1) {
                if (native.rightAt(j) !== action) {
                    continue;
                }
                const leaf = valueType(tree, forms, new Id<TypeRow>(native.leftAt(j)));
                if (leaf === null) {
                    return false;
                }
                leaves.append(tree.types.add(leaf));
            }
            if (leaves.count() !== 0) {
                end.nativeRoutes = tree.types.run(leaves);
            }
        }
        tree.items.add(end);
    }
    return true;
}

function declarations(
    tree: mut<Tree>,
    program: Program,
    forms: Layout,
    structs: OutputStructs,
    modules: mut<OutputModules>,
): Refusal | null {
    const typesOf = new Forms(program, forms);
    const suppliers = new Suppliers(typesOf, structs);
    if (!staticTraits(tree, typesOf)) {
        return internal("static interface requirement", null);
    }
    if (!foreignEnds(tree, typesOf)) {
        return internal("foreign end subject", null);
    }
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        if (program.types.kind(type).same(kindInterface)) {
            if (!trait(tree, typesOf, type, structs.deliveries, modules)) {
                const view = program.interfaceLayout(type);
                return internal("interface delivery", view === null ? null : siteOf(program, view.origin));
            }
            continue;
        }
        if (program.types.kind(type).same(kindCallable)) {
            continue;
        }
        if (tagged(program, type)) {
            if (forms.families.groups().type(type).same(type) && !variant(tree, program, type, forms)) {
                return internal("union payload", null);
            }
            if (!suppliers.supplyEnds(tree, modules, typesOf, type, null)) {
                return internal("union end application", null);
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
            if (!forms.families.groups().type(type).same(type)) {
                continue;
            }
            const generic = forms.families.applied(type);
            let args = new IdList<Type>();
            for (let j: uint32 = 0; !generic && j < program.types.argumentCount(type); j += 1) {
                const parameter = program.types.argument(type, j);
                const arg = nativeArgument(tree, typesOf, parameter);
                if (arg === null) {
                    return internal("native class type argument", site);
                }
                args.append(tree.types.add(arg));
            }
            const spelling = rustPath(tree, path);
            let alias = new NativeAlias(forms.structs.name(type), spelling, tree.types.run(args));
            alias.generic = generic;
            alias.scoped = forms.environments.group(type);
            alias.lifetime = !alias.scoped && forms.lifetime(type);
            place(tree, modules, typesOf, type, alias);
            continue;
        }
        const aliasName = forms.structs.application(type, false);
        const aliasModule = forms.selection.facts.names.home(type);
        if (aliasName !== null && aliasModule !== null) {
            const application = valueType(tree, typesOf, type);
            if (application === null || application.actuals === null) {
                return internal("closed application alias", site);
            }
            let alias = new NativeAlias(aliasName, application.name, application.actuals);
            alias.applicationLifetimes = application.lifetimes;
            modules.declare(aliasModule, alias);
        }
        const row = structure(tree, typesOf, type, i < structs.exposed);
        if (is<Refusal>(row)) {
            return row;
        }
        const owner = forms.families.groups().type(type);
        if (owner.same(type)) {
            place(tree, modules, typesOf, type, row);
        }
        if (!threadPromises(tree, typesOf, type, row.form.lifetimes)) {
            return internal("condition of a promise", site);
        }
        if (!suppliers.supplyEnds(tree, modules, typesOf, type, row)) {
            return internal("end argument application", site);
        }
        if (!forms.ends(type)) {
            continue;
        }
        const stepOnly = !forms.families.releaseOwner(type).same(type);
        if (stepOnly && (forms.stepGroup(type) === null || forms.descendingField(type) !== null)) {
            continue;
        }
        const end = structureEnd(tree, typesOf, type, row);
        if (is<Refusal>(end)) {
            return end;
        }
        if (end !== null) {
            place(tree, modules, typesOf, owner, end);
        }
    }
    return environments(tree, typesOf);
}

function environments(tree: mut<Tree>, typesOf: Forms): Refusal | null {
    const program: borrow<Program> = typesOf.program;
    const forms: borrow<Layout> = typesOf.layout;
    for (let i: uint32 = 0; i < program.closures(); i += 1) {
        const id = new Id<ClosureKey>(i);
        const number = forms.selection.facts.bodies.closure(id);
        if (
            forms.selection.facts.index.body(number) &&
            rowCount(forms.selection.environment(id)) !== 0 &&
            forms.families.written.body(id).number === number &&
            !environment(tree, typesOf, id)
        ) {
            return internal("capture representation or cleanup", siteOf(program, program.closure(id).origin));
        }
    }
    return null;
}

function structureEnd(tree: mut<Tree>, forms: Forms, type: TypeId, row: Struct): TypeEnd | Refusal | null {
    const stepOnly = !forms.layout.families.releaseOwner(type).same(type);
    const method = releaseMethod(tree, forms.program, forms.layout, type);
    if (method === null || is<Refusal>(method)) {
        return method;
    }
    let end = new TypeEnd(row.name, row.form.lifetimes, row.parameters, method);
    end.stepOnly = stepOnly;
    if (row.parameters !== null) {
        if (stepOnly) {
            const application = valueType(tree, forms, type);
            if (application === null || application.actuals === null) {
                return internal("queue step application", null);
            }
            end.releaseArguments = application.actuals;
        } else {
            applyEnd(tree, forms, type, end);
        }
    }
    return end;
}

class Suppliers {
    private readonly open: PairIndex;

    constructor(forms: Forms, structs: OutputStructs) {
        const families: borrow<Families> = forms.layout.families;
        let found = new PairIndex();
        for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
            const type = structs.types.at(i);
            if (
                !families.ends.consumingEnd(type) ||
                !families.releaseOwner(type).same(type) ||
                !families.applied(type)
            ) {
                continue;
            }
            const count = families.arity(forms.program, type);
            let all = count !== 0 && families.width(forms.program, type) === count;
            for (let j: uint32 = 0; j < count && all; j += 1) {
                all = !families.fixedRelease(forms.program, type, j);
            }
            if (all) {
                found.insert(families.groups().type(type).position, families.ends.operation(type), 1);
            }
        }
        this.open = move(found);
    }

    private required(families: Families, type: TypeId, partner: TypeId, fails: boolean): boolean {
        const owner = families.groups().type(type);
        const operation: uint32 = fails ? 2 : 1;
        if (this.open.lookup(owner.position, operation) !== null) {
            return false;
        }
        const direct = families.bounds.suppliesEnd(type, owner, fails);
        if (type.same(partner)) {
            return direct;
        }
        const other = families.groups().type(partner);
        return (
            this.open.lookup(other.position, operation) === null &&
            (direct || families.bounds.suppliesEnd(partner, other, fails))
        );
    }

    supplyEnds(tree: mut<Tree>, modules: mut<OutputModules>, forms: Forms, type: TypeId, row: Struct | null): boolean {
        const families: borrow<Families> = forms.layout.families;
        const owner = families.groups().type(type);
        const partner = row === null ? forms.layout.partner(type) : type;
        const other = families.groups().type(partner);
        const plain = families.bounds.plainLayout(owner) && families.bounds.plainLayout(other);
        if (plain && !owner.same(type)) {
            return true;
        }
        const ordinary = this.required(families, type, partner, false);
        const checked = this.required(families, type, partner, true);
        if (!ordinary && !checked) {
            return true;
        }
        const count: uint32 = families.applied(type) ? families.arity(forms.program, type) : 0;
        const parameters = row === null ? structParameters(tree, forms, type, count) : row.parameters;
        const name = row === null ? forms.layout.structs.unions.name(forms.program, type, false) : row.name;
        const lifetimes: uint32 = row === null ? (forms.layout.lifetime(type) ? 1 : 0) : row.form.lifetimes;
        const application = !plain && parameters !== null ? valueType(tree, forms, type) : null;
        if (!plain && parameters !== null && application === null) {
            return false;
        }
        const explicit = families.ends.consumingEnd(type) || families.ends.consumingEnd(partner);
        for (let action: uint32 = 0; action < 2; action += 1) {
            const fails = action !== 0;
            if (fails ? !checked : !ordinary) {
                continue;
            }
            const cleanup = supplyEnd(tree, fails, explicit);
            let supplied = new TypeEnd(name, lifetimes, parameters, cleanup);
            if (plain) {
                supplied.releaseParameters = parameters;
            } else if (application !== null) {
                const inner = application.inner;
                const bare = application.name === "Option" && inner !== null ? tree.types.at(inner) : application;
                supplied.releaseArguments = bare.actuals;
            }
            if (row === null) {
                tree.items.add(supplied);
            } else {
                place(tree, modules, forms, owner, supplied);
            }
        }
        return true;
    }
}

function supplyEnd(tree: mut<Tree>, fails: boolean, explicit: boolean): Cleanup {
    let body = new IdList<Statement>();
    if (explicit) {
        const receiver = tree.expressions.add(new Receiver(false));
        body.append(tree.addStatement(new Destroy(receiver, false, false), 0));
    }
    return new Cleanup(tree.block(body), fails, false, false, null);
}

function place(
    tree: mut<Tree>,
    modules: mut<OutputModules>,
    typesOf: Forms,
    type: TypeId,
    row: Struct | TypeEnd | NativeAlias,
): void {
    const home = definitionHome(typesOf.program, typesOf.layout.selection, typesOf.layout.families, type);
    if (home === null) {
        tree.items.add(row);
    } else {
        modules.declare(home, row);
    }
}

function structure(tree: mut<Tree>, typesOf: Forms, type: TypeId, exposed: boolean): Struct | Refusal {
    const program: borrow<Program> = typesOf.program;
    const forms: borrow<Layout> = typesOf.layout;
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    const site = layout === null ? null : siteOf(program, layout.origin);
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return internal("aggregate layout", site);
    }
    let types = new IdList<Type>();
    const access =
        exposed && program.types.kind(type).same(kindRecord) && !forms.releasing.has(type) && !forms.carriesLoan(type)
            ? tree.getters.count()
            : null;
    const reads = readRecord(program, forms.families.source, type) ? readParameters(tree, typesOf, type) : null;
    for (let j: uint32 = 0; j < fields.count; j += 1) {
        const word = fieldName(program, forms.fields, type, j);
        tree.fields.add(new FieldWord(word, fieldParameter(word, forms.styleNames, j)));
        if (access !== null) {
            tree.getters.add(getterName(word, forms.styleNames));
        }
        if (reads !== null) {
            types.append(tree.types.item(reads, j));
            continue;
        }
        const storage = fieldStorage(tree, typesOf, type, j);
        if (storage === null) {
            return internal("field type", site);
        }
        types.append(tree.types.add(storage));
    }
    const run = tree.types.run(types);
    const attributes = layout === null ? null : marks(tree, program, forms, layout.origin, type);
    const copies = new CopyForm(program.implicit(type), forms.bitwise(type));
    let form = new StructForm(
        copies,
        needsStride(program, forms.boxes, type),
        access,
        forms.selection.facts.contents.finish(type),
        tree.fields.count() - fields.count,
    );
    form.authored = true;
    form.lifetimes = reads === null ? forms.lifetimeCount(type) : 0;
    let row = new Struct(forms.structs.name(type), run, form, attributes);
    if (reads !== null) {
        row.parameters = reads;
    } else if (forms.families.applied(type)) {
        const parameters = structParameters(tree, typesOf, type, forms.families.width(program, type));
        row.parameters = parameters;
        const marker = forms.families.marker(program, forms.fields, type);
        if (marker !== null && parameters !== null) {
            let absent = new IdList<Type>();
            for (let i: uint32 = 0; i < parameters.count; i += 1) {
                if (
                    !forms.families.stored(program, type, i) &&
                    tree.types.at(tree.types.item(parameters, i)).constDomain === null
                ) {
                    absent.append(tree.types.item(parameters, i));
                }
            }
            row.phantoms = tree.types.run(absent);
            row.marker = marker;
        }
    }
    const problem = packing(tree, program, type, row);
    if (problem !== null) {
        return problem;
    }
    return row;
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
    const recursive = layout.stepGroup(type) !== null;
    const executor = layout.releaseExecutor(type);
    const descend = recursive ? layout.descendingField(type) : null;
    let body = new IdList<Statement>();
    const hook = is<CleanupRow>(cleanup) ? cleanup.hook : null;
    if (hook !== null) {
        const receiver = tree.expressions.add(new Receiver(recursive && descend === null));
        let inputs = new IdList<Expression>();
        const native = layout.drops(program, type);
        inputs.append(native ? receiver : tree.expressions.add(new Address(receiver, true, true)));
        const target = layout.selection.facts.bodies.instance(hook);
        if (bodyExecutor(layout.selection, target)) {
            if (executor === null) {
                return internal("release executor", site);
            }
            callerArgument(tree, inputs, false);
        }
        const run = tree.expressions.run(inputs);
        const adapt =
            !layout.selection.facts.failures.body(target) && layout.families.written.at(hook).body.signature.fails;
        let invoke = new Invoke(layout.routines.at(hook), run, adapt ? false : null);
        if (!native && layout.consumes(type, invoke.item.name)) {
            invoke.receiverSyntax = false;
            invoke.ownerActuals = new CurrentOwner();
        }
        const call = tree.expressions.add(move(invoke));
        body.append(
            tree.addStatement(
                layout.selection.facts.failures.body(target) ? new Attempt(call, true, false) : new Evaluate(call),
                0,
            ),
        );
        if (native) {
            return new NativeDrop(tree.block(body), null, false);
        }
    }
    if (descend !== null) {
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return internal("recursive field", site);
        }
        const field = program.field(program.at(fields, descend));
        const children = program.types.kind(field.type).same(kindList);
        const name = fieldName(program, layout.fields, type, descend);
        if (layout.nativeDescent(type)) {
            return new NativeDrop(tree.block(body), name, children);
        }
        return new Descent(name, children, tree.block(body), layout.releasing.throws(type), executor);
    }
    if (!schedule(tree, program, layout, type, body)) {
        return internal("struct field release", site);
    }
    let result = new Cleanup(tree.block(body), layout.releasing.throws(type), recursive, hook !== null, executor);
    result.group = layout.stepGroup(type);
    return result;
}
