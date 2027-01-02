import { questionBounds } from "./questions.js";
import { carrierWord } from "@types/rows/carrier";
import type { PublishedExpression } from "@program/targets/control/bodies";
import { Read } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { Program } from "@program/rows/program";
import { routineSubject } from "@program/targets/parameters/subject";
import { constructorType, familyBound, projection } from "./constructors.js";
import { joinBounds, joinedType } from "./joins.js";
import { evaluationBounds } from "./evaluations.js";
import { inferred, ownerCount } from "./inference.js";
import { numericRule } from "../values/number.js";
import { scalarType } from "../../layout/shape.js";
import { readSelector, type Bounds, type Term } from "../../layout/bounds.js";
import type { Families } from "../../layout/definitions.js";
import type { Layout } from "../../layout/layout.js";
import { RustNames, typeWord } from "../../selection/names.js";
import { nullable, readRecord } from "../../layout/union.js";
import { optionalPayload } from "@program/types/type-contents";
import { rowAt, rowCount } from "@platform/list";
import { Cloned } from "../../tree/expression.js";
import { resultPassing } from "../../layout/loan.js";
import { executorReference, valueExecutor } from "../../layout/driver.js";
import type { Expression } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { OverloadKey, type ExternalId, type InstanceId, type InstanceKey } from "@core/storage/key";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { sliceUnits } from "@platform/strings";
import type { Use } from "@program/targets/control/events";
import type { borrow } from "@platform/core";
import type { Definitions } from "@program/targets/definitions";
import { representation } from "../../layout/carrier.js";
import {
    kindArray,
    kindUInt32,
    kindStaticValue,
    kindCallable,
    kindList,
    kindSlice,
    kindNominal,
    kindRecord,
    kindString,
    kindUnion,
} from "@types/domains/domains";
import {
    Variable,
    Application,
    ConstructorType,
    InterfaceType,
    type PassingMode,
    type TypeId,
} from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import { Forms, contentType, wholeType, valueType, fieldType, nativeArgument } from "./typing.js";

export function parameter(index: uint32): Type {
    const letter = sliceUnits("TUVWXYZABCDEFGHIJKLMNOPQRS", index, index + 1);
    return new Type(letter === null ? concat("T", decimal(index)) : letter, null, null, null);
}

// Only an actual call to the explicit end trait requires a bound. Native
// destruction is available at every Rust type and imposes no requirement.
export function endBound(layout: Layout, type: TypeId, ordered: boolean): string | null {
    if (!layout.ends(type) || (!ordered && layout.nativeEnd(type))) {
        return null;
    }
    const name = layout.releasing.throws(type) ? "tsonic_runtime::TryRelease" : "tsonic_runtime::Release";
    const executor = layout.releaseExecutor(type);
    return executor === null ? name : concat(name, concat("With<", concat(executor, ">")));
}

export function releaseRoute(layout: Layout, name: string): string {
    const route = name === "tsonic_runtime::TryRelease" ? layout.structs.tryEndRoute : layout.structs.endRoute;
    if (route === "" || (name !== "tsonic_runtime::TryRelease" && name !== "tsonic_runtime::Release")) {
        throw new Error("Missing native release projection");
    }
    return concat("crate::tsonic_types::", route);
}

export function endOfParameter(layout: Layout, caller: InstanceId, position: uint32): string | null {
    const families: borrow<Families> = layout.families;
    const id = families.groups().instance(caller);
    let result: string | null = null;
    for (let action: uint32 = 1; action <= 4; action += 1) {
        const supplied = families.bounds.requiredEnd(id, position, action);
        if (supplied !== null) {
            const name = endBound(layout, supplied, true);
            if (name !== null) {
                const bound = families.bounds.routed(id, position, action) ? releaseRoute(layout, name) : name;
                result = result === null ? bound : concat(result, concat(" + ", bound));
            }
        }
    }
    return result;
}

// Each application in a predicate quantifies its own fresh loans.
// Number them after the surrounding signature, never on a cached type.
class Quantifier {
    next: uint32;

    constructor(start: uint32) {
        this.next = start;
    }

    bind(this: mut<Quantifier>, tree: mut<Tree>, value: Type): Type {
        let result = value;
        if (value.lifetimes !== 0) {
            result.bound = true;
            result.content = true;
            result.inside = this.next + 1;
            result.names = tree.lifetimes.count();
            for (let i: uint32 = 0; i < value.lifetimes; i += 1) {
                this.next += 1;
                tree.lifetimes.append(this.next);
            }
        }
        return result;
    }
}

function termType(tree: mut<Tree>, forms: Forms, term: Term, loans: mut<Quantifier>, quantified: boolean): Type {
    const slot = term.slot;
    if (slot !== null) {
        return parameter(slot);
    }
    if (term.count === 0) {
        const fixed = argument(tree, forms, null, null, term.type);
        return quantified ? loans.bind(tree, fixed) : fixed;
    }
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < term.count; i += 1) {
        const child = rowAt(forms.layout.families.bounds.arguments, term.first + i);
        const value = termType(tree, forms, child, loans, quantified);
        args.append(tree.types.add(value));
    }
    const kind = forms.program.types.kind(term.type);
    if (kind.same(kindList) || optionalPayload(forms.program, term.type) !== null) {
        return new Type(kind.same(kindList) ? "Vec" : "Option", args.at(0), null, null);
    }
    const actuals = tree.types.run(args);
    const applied = application(tree, forms, term.type, actuals);
    const value = quantified ? loans.bind(tree, applied) : applied;
    return kind.same(kindUnion) && nullable(forms.program, term.type)
        ? new Type("Option", tree.types.add(value), null, null)
        : value;
}

export function predicateArgument(tree: mut<Tree>, forms: Forms, term: Term): Type {
    let loans = new Quantifier(0);
    return termType(tree, forms, term, loans, false);
}

function predicateTrait(tree: mut<Tree>, forms: Forms, index: uint32, loans: mut<Quantifier>): Type {
    const bound = rowAt(forms.layout.families.bounds.clauses, index);
    const key = bound.witness;
    const witness = rowAt(forms.layout.families.bounds.witnesses, key);
    const count = witness.parameters(forms.program);
    const path = concat("crate::tsonic_types::", rowAt(forms.layout.structs.contracts, key));
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    if (count !== 0) {
        let args = new IdList<Type>();
        for (let j: uint32 = 0; j < count; j += 1) {
            const term = rowAt(forms.layout.families.bounds.arguments, bound.first + j);
            const item = termType(tree, forms, term, loans, true);
            args.append(tree.types.add(item));
        }
        trait.actuals = tree.types.run(args);
    }
    return trait;
}

export function scalarName(page: Source, type: TypeId): string {
    const owner = page.body.id;
    const routine = is<Id<InstanceKey>>(owner) ? owner : page.program.closure(owner).owner;
    const slot = page.layout.families.binder(page.program, routine, type);
    if (slot !== null) {
        return parameter(slot).name;
    }
    const scalar = scalarType(page.program.types.kind(type));
    if (scalar === null) {
        throw new Error("The written operation has no numeric binder");
    }
    return scalar.name;
}

function readType(bounds: Bounds, id: InstanceId, position: uint32): Type | null {
    const name = parameter(position).name;
    if (bounds.projectsRead(id, position)) {
        return new Type(concat(name, "::View"), null, null, null);
    }
    return bounds.addsRead(id, position) ? new Type(concat("Read", name), null, null, null) : null;
}

export function readSubject(page: Source, type: TypeId): Type | null {
    const owner = page.body.id;
    const id = is<Id<InstanceKey>>(owner) ? owner : page.program.closure(owner).owner;
    const position = page.layout.families.binder(page.program, id, type);
    return position === null
        ? null
        : readType(page.layout.families.bounds, page.layout.families.groups().instance(id), position);
}

function readPredicates(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    const bounds: borrow<Bounds> = page.layout.families.bounds;
    const subject = routineSubject(page.program, page.layout.selection, id);
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        const view = readType(bounds, id, i);
        if (view === null) {
            continue;
        }
        const owner = parameter(i).name;
        if (bounds.addsRead(id, i)) {
            let binder = parameter(i);
            let traits = new IdList<Type>();
            const bound = concat("std::borrow::Borrow<", concat(view.name, ">"));
            traits.append(tree.types.add(new Type(bound, null, null, null)));
            binder.bounds = tree.types.run(traits);
            rows.append(tree.types.add(binder));
        }
        if (bounds.copyBound(id, i) !== null) {
            let copied = view;
            let traits = new IdList<Type>();
            const bound = concat("ToOwned<Owned = ", concat(owner, ">"));
            traits.append(tree.types.add(new Type(bound, null, null, null)));
            copied.bounds = tree.types.run(traits);
            rows.append(tree.types.add(copied));
        }
    }
}

function scalarPredicates(tree: mut<Tree>, forms: Forms, id: InstanceId, rows: mut<IdList<Type>>): void {
    const bounds: borrow<Bounds> = forms.layout.families.bounds;
    const start = rows.count();
    for (let i: uint32 = 0; i < rowCount(bounds.scalars); i += 1) {
        const item = rowAt(bounds.scalars, i);
        if (!item.routine.same(id)) {
            continue;
        }
        let subject = predicateArgument(tree, forms, item.left);
        const other = item.right;
        const right = other === null ? null : predicateArgument(tree, forms, other).name;
        const op = item.operation;
        const name =
            op === null ? "tsonic_runtime::number::Literal" : numericRule(op.operation, subject.name, right).bound;
        if (name === null) {
            continue;
        }
        const slot = item.left.slot;
        if (slot !== null && (name === "PartialEq" || name === "PartialOrd")) {
            const read = readType(bounds, id, slot);
            if (read !== null) {
                subject = read;
            }
        }
        let seen = false;
        for (let j = start; j < rows.count(); j += 1) {
            const prior = tree.types.at(rows.at(j));
            const predicates = prior.bounds;
            if (
                prior.name === subject.name &&
                predicates !== null &&
                tree.types.at(tree.types.item(predicates, 0)).name === name
            ) {
                seen = true;
                break;
            }
        }
        if (!seen) {
            let names = new IdList<Type>();
            names.append(tree.types.add(new Type(name, null, null, null)));
            subject.bounds = tree.types.run(names);
            rows.append(tree.types.add(subject));
        }
    }
}

export function traitBounds(
    tree: mut<Tree>,
    forms: Forms,
    id: InstanceId,
    start: uint32,
    rows: mut<IdList<Type>>,
): void {
    for (let i: uint32 = 0; i < rowCount(forms.layout.families.bounds.clauses); i += 1) {
        const bound = rowAt(forms.layout.families.bounds.clauses, i);
        if (!bound.routine.same(id)) {
            continue;
        }
        let earlier = false;
        for (let j: uint32 = 0; j < i; j += 1) {
            if (forms.layout.families.bounds.sameSubject(i, j)) {
                earlier = true;
                break;
            }
        }
        if (earlier) {
            continue;
        }
        let loans = new Quantifier(start);
        let subject = termType(tree, forms, bound.subject, loans, true);
        const slot = bound.subject.slot;
        const key = rowAt(forms.layout.families.bounds.witnesses, bound.witness).requirement;
        if (slot !== null && is<OverloadKey>(key) && readSelector(forms.program, key)) {
            const read = readType(forms.layout.families.bounds, id, slot);
            if (read !== null) {
                subject = read;
            }
        }
        let traits = new IdList<Type>();
        for (let j = i; j < rowCount(forms.layout.families.bounds.clauses); j += 1) {
            if (forms.layout.families.bounds.sameSubject(i, j)) {
                const trait = predicateTrait(tree, forms, j, loans);
                traits.append(tree.types.add(trait));
            }
        }
        subject.bounds = tree.types.run(traits);
        subject.declared = loans.next - start;
        rows.append(tree.types.add(subject));
    }
}

function predicates(tree: mut<Tree>, page: Source, id: InstanceId, start: uint32): Run<Type> | null {
    let rows = new IdList<Type>();
    const forms = new Forms(page.program, page.layout);
    traitBounds(tree, forms, id, start, rows);
    readPredicates(tree, page, id, rows);
    scalarPredicates(tree, forms, id, rows);
    evaluationBounds(tree, page, id, rows);
    joinBounds(tree, forms, id, rows);
    questionBounds(tree, forms, id, rows);
    return rows.count() === 0 ? null : tree.types.run(rows);
}

export function constDomain(program: Program, actual: TypeId): string | null {
    const domain = program.types.staticDomain(actual);
    if (domain === null) {
        return null;
    }
    const kind = program.types.kind(domain);
    if (kind.same(kindUInt32)) {
        return "usize";
    }
    const scalar = scalarType(kind);
    if (scalar === null) {
        throw new Error("Missing native const parameter domain");
    }
    return scalar.name;
}

function parameters(tree: mut<Tree>, offset: uint32, count: uint32, page: Source, method: boolean): Run<Type> | null {
    const key = page.body.id;
    if (!is<Id<InstanceKey>>(key)) {
        return null;
    }
    const families: borrow<Families> = page.layout.families;
    const subject = routineSubject(page.program, page.layout.selection, key);
    let rows = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const position = offset + i;
        if (!families.varying(key, position)) {
            continue;
        }
        let slot = parameter(position);
        slot.constDomain = constDomain(page.program, subject.actual(page.program, position));
        if (slot.constDomain === null) {
            const first = families.groups().instance(key);
            const owner = subject.owner;
            const stored =
                owner === null || position >= subject.offset
                    ? null
                    : families.bounds.cellBound(families.groups().type(owner), position);
            slot.requirement =
                families.bounds.wordBound(first, position) ?? stored ?? families.bounds.copyBound(first, position);
            if (families.bounds.unsized(first, position)) {
                slot.requirement = "?Sized";
            } else if (families.bounds.projectsRead(first, position)) {
                const bound = concat("crate::tsonic_types::", page.layout.structs.readForm);
                const prior = slot.requirement;
                slot.requirement = prior === null ? bound : concat(prior, concat(" + ", bound));
            }
            slot.requirement = familyBound(
                new Forms(page.program, page.layout),
                subject.actual(page.program, position),
                slot.requirement,
            );
            const release = endOfParameter(page.layout, key, position);
            if (release !== null) {
                const prior = slot.requirement;
                slot.requirement = prior === null ? release : concat(prior, concat(" + ", release));
            }
        }
        rows.append(tree.types.add(slot));
    }
    if (method) {
        const first = families.groups().instance(key);
        for (let i: uint32 = 0; i < subject.count; i += 1) {
            if (families.bounds.addsRead(first, i)) {
                let view = new Type(concat("Read", parameter(i).name), null, null, null);
                view.requirement = "?Sized";
                rows.append(tree.types.add(view));
            }
        }
    }
    return rows.count() === 0 ? null : tree.types.run(rows);
}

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

export function readParameters(tree: mut<Tree>, forms: Forms, type: TypeId): Run<Type> {
    let names = new RustNames();
    let parameters = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(type); i += 1) {
        const word = names.styled("", decimal(i), readName(forms, type, i), "_");
        parameters.append(tree.types.add(new Type(word, null, null, null)));
    }
    return tree.types.run(parameters);
}

export function structParameters(tree: mut<Tree>, forms: Forms, owner: TypeId, count: uint32): Run<Type> | null {
    if (count === 0) {
        return null;
    }
    const head = forms.program.types.at(owner).shape;
    let rows = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual = is<InterfaceType>(head)
            ? forms.program.types.argument(head.actuals, i)
            : forms.layout.families.storageArgument(forms.program, owner, i);
        let slot = parameter(i);
        slot.constDomain = constDomain(forms.program, actual);
        slot.requirement = forms.layout.pointerView(owner, i)
            ? "?Sized"
            : forms.layout.families.bounds.cellBound(forms.layout.families.groups().type(owner), i);
        if (forms.layout.families.projects(owner, i)) {
            slot.requirement = familyBound(forms, actual, slot.requirement);
        }
        rows.append(tree.types.add(slot));
    }
    return tree.types.run(rows);
}

function receiver(page: Source, id: InstanceId): TypeId | null {
    const owner = page.program.instance(id).application.owner;
    return owner !== null && page.layout.families.applied(owner) ? owner : null;
}

function parameterSlot(forms: Forms, scope: InstanceId | TypeId | null, shape: Variable, open: TypeId): uint32 | null {
    if (scope === null) {
        return shape.position;
    }
    if (is<Id<InstanceKey>>(scope)) {
        return forms.layout.families.binder(forms.program, scope, open);
    }
    const record = forms.program.types.kind(scope).same(kindRecord);
    if (record || forms.program.types.kind(scope).same(kindUnion)) {
        const source: borrow<Definitions> = forms.layout.families.source;
        const family = record ? source.record(scope) : source.union(scope);
        if (family !== null) {
            for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
                if (rowAt(family.parameters, i).type.same(open)) {
                    return i;
                }
            }
        }
        throw new Error("Missing parameter of Rust family");
    }
    if (forms.program.types.kind(scope).same(kindNominal)) {
        return forms.layout.families.fixedRelease(forms.program, scope, shape.position) ? null : shape.position;
    }
    const contract = forms.program.types.at(scope).shape;
    if (is<InterfaceType>(contract)) {
        if (shape.declaration.same(contract.declaration)) {
            return shape.position;
        }
        for (let i: uint32 = 0; i < contract.actuals.count; i += 1) {
            if (open.same(forms.program.types.argument(contract.actuals, i))) {
                return i;
            }
        }
    }
    throw new Error("Missing parameter of Rust contract");
}

export function bridgeType(tree: mut<Tree>, forms: Forms, id: ExternalId, position: uint32, storage: Type): Type {
    const member = forms.program.external(id);
    const owner = member.application.owner;
    const pattern = member.pattern;
    if (owner === null || pattern === null || forms.layout.families.groups().external(id) === null) {
        return storage;
    }
    const count = member.signature.inputs.count;
    const offset: uint32 = member.signature.receiver ? 1 : 0;
    if (position < offset || (position === count && !member.signature.receiver)) {
        let applied = new Type(forms.layout.structs.path(owner), null, null, null);
        applied.actuals = structParameters(tree, forms, owner, forms.program.types.argumentCount(owner));
        return wrapped(tree, storage, applied);
    }
    const formal =
        position === count
            ? forms.program.types.resultType(pattern)
            : forms.program.types.parameterType(pattern, position - offset);
    const shape = forms.program.types.at(formal).shape;
    if (!is<Variable>(shape)) {
        throw new Error("Missing parameter of an open native class operation");
    }
    return wrapped(tree, storage, parameter(shape.position));
}

export function contractType(tree: mut<Tree>, forms: Forms, contract: TypeId, open: TypeId, closed: TypeId): Type {
    return argument(tree, forms, contract, open, closed);
}

function pointerType(tree: mut<Tree>, forms: Forms, scope: InstanceId | TypeId | null, open: TypeId, id: TypeId): Type {
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.parameterCount(id); i += 1) {
        const closed = forms.program.types.parameterType(id, i);
        const written = forms.program.types.parameterType(open, i);
        const storage = contentType(tree, forms, closed, forms.program.types.parameterAccess(id, i), false);
        if (storage === null) {
            throw new Error("Missing input of a stored function pointer");
        }
        const input = argument(tree, forms, scope, written, closed);
        const passed = wrapped(tree, storage, input);
        args.append(tree.types.add(passed));
    }
    if (valueExecutor(forms.layout.selection, id)) {
        const executor = executorReference(tree, forms.layout.executorPath());
        if (executor === null) {
            throw new Error("Missing executor of a stored function pointer");
        }
        args.append(tree.types.add(executor));
    }
    const output = forms.program.types.resultType(id);
    const result = contentType(tree, forms, output, resultPassing(forms.program.types.resultBinding(id).access), false);
    if (result === null) {
        throw new Error("Missing result of a stored function pointer");
    }
    const writtenResult = forms.program.types.resultType(open);
    let value = result;
    if (forms.program.types.open(writtenResult)) {
        const inner = argument(tree, forms, scope, writtenResult, output);
        value = wrapped(tree, result, inner);
    }
    let pointer = new Type(
        forms.layout.arrow(forms.program, id).plain ? "fn" : "try-fn",
        tree.types.add(value),
        null,
        null,
    );
    pointer.actuals = tree.types.run(args);
    return pointer;
}

export function argument(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    if (open !== null) {
        if (!forms.program.types.at(open).open && !open.same(id)) {
            return argument(tree, forms, scope, null, open);
        }
        const shape = forms.program.types.at(open).shape;
        if (is<Variable>(shape) && !shape.asked) {
            const slot = parameterSlot(forms, scope, shape, open);
            if (slot !== null) {
                return parameter(slot);
            }
        }
        if (scope !== null && is<Id<InstanceKey>>(scope) && forms.program.types.kind(open).same(kindUnion)) {
            const joined = joinedType(tree, forms, scope, open);
            if (joined !== null) {
                return joined;
            }
        }
        if (is<ConstructorType>(shape)) {
            return constructorType(tree, forms, scope, open, id);
        }
        if (is<Application>(shape)) {
            const projected = projection(tree, forms, scope, shape, id);
            if (projected !== null) {
                return projected;
            }
        }
        const kind = forms.program.types.kind(open);
        if (
            kind.same(kindCallable) &&
            forms.program.types.open(open) &&
            forms.layout.arrow(forms.program, id).pointer
        ) {
            return pointerType(tree, forms, scope, open, id);
        }
        const present = optionalPayload(forms.program, open);
        const closed = optionalPayload(forms.program, id);
        if (present !== null && closed !== null) {
            const child = argument(tree, forms, scope, present, closed);
            return new Type("Option", tree.types.add(child), null, null);
        }
        if (kind.same(kindArray)) {
            const element = argument(
                tree,
                forms,
                scope,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            const term = forms.program.types.extent(open);
            const number = forms.program.types.at(term).shape;
            if (is<Variable>(number) && !number.asked) {
                const slot = parameterSlot(forms, scope, number, term);
                if (slot !== null) {
                    return new Type("", tree.types.add(element), parameter(slot).name, null);
                }
            }
            const extent = forms.program.types.size(forms.program.types.extent(id));
            return new Type("", tree.types.add(element), extent, null);
        }
        if (kind.same(kindList) || kind.same(kindSlice)) {
            const child = argument(
                tree,
                forms,
                scope,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            return new Type(kind.same(kindSlice) ? "slice" : "Vec", tree.types.add(child), null, null);
        }
        const carrier = forms.program.types.carrier(open);
        if (carrier !== null && forms.program.types.open(open)) {
            const closedCarrier = forms.program.types.carrier(id);
            if (closedCarrier === null || !carrier.kind.same(closedCarrier.kind)) {
                throw new Error("Rust carrier shape disagrees with its declared type");
            }
            const child = argument(tree, forms, scope, carrier.element, closedCarrier.element);
            if (carrier.kind.same(carrierWord)) {
                return new Type("tsonic_runtime::atomic::Cell", tree.types.add(child), null, null);
            }
            const block = representation(
                tree,
                closedCarrier,
                forms.program.types.kind(closedCarrier.element),
                child,
                false,
            );
            if (block === null) {
                throw new Error("Missing Rust block element");
            }
            return block;
        }
        if (
            (kind.same(kindUnion) || kind.same(kindRecord) || kind.same(kindNominal)) &&
            forms.layout.families.applied(id)
        ) {
            const actuals = typeArguments(tree, forms, scope, open, id);
            const value = application(tree, forms, id, actuals);
            return kind.same(kindUnion) && nullable(forms.program, id)
                ? new Type("Option", tree.types.add(value), null, null)
                : value;
        }
    }
    const value = forms.program.types.kind(id).same(kindStaticValue)
        ? nativeArgument(tree, forms, id)
        : valueType(tree, forms, id);
    if (value === null) {
        throw new Error("Missing Rust type argument");
    }
    return value;
}

function application(tree: mut<Tree>, forms: Forms, id: TypeId, actuals: Run<Type>): Type {
    const choice = forms.program.types.kind(id).same(kindUnion);
    const path = choice ? forms.layout.structs.unions.path(forms.program, id, false) : forms.layout.structs.path(id);
    tree.usage.name(path);
    let value = new Type(path, null, null, null);
    value.actuals = actuals;
    value.readFields = readRecord(forms.program, forms.layout.families.source, id);
    value.lifetimes = choice ? (forms.layout.lifetime(id) ? 1 : 0) : forms.layout.lifetimeCount(id);
    return value;
}

function typeArguments(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Run<Type> {
    let args = new IdList<Type>();
    const count = forms.layout.families.width(forms.program, id);
    const declared = forms.layout.families.arity(forms.program, id);
    const reads = readRecord(forms.program, forms.layout.families.source, id);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (reads) {
            const storage = fieldType(tree, forms, id, i);
            if (storage === null) {
                throw new Error("Missing read field storage");
            }
            const origin = open === null ? null : forms.program.types.argument(open, i);
            let field = storage;
            if (origin !== null && forms.program.types.open(origin)) {
                const actual = forms.program.types.argument(id, i);
                const shape = forms.program.types.at(origin).shape;
                if (!is<Variable>(shape) || parameterSlot(forms, scope, shape, origin) !== null) {
                    const value = argument(tree, forms, scope, origin, actual);
                    let reference = new Type("&", tree.types.add(value), null, null);
                    reference.letter = field.letter;
                    reference.inside = field.inside;
                    reference.names = field.names;
                    reference.permanent = field.permanent;
                    field = reference;
                }
            }
            args.append(tree.types.add(field));
            continue;
        }
        const origin =
            open === null || i >= declared ? null : forms.layout.families.argument(forms.program, id, open, i);
        const stored = forms.layout.families.storageArgument(forms.program, id, i);
        const slot =
            origin !== null && is<Id<InstanceKey>>(scope) && forms.layout.pointerView(id, i)
                ? forms.layout.families.binder(forms.program, scope, origin)
                : null;
        const read =
            slot !== null && is<Id<InstanceKey>>(scope)
                ? readType(forms.layout.families.bounds, forms.layout.families.groups().instance(scope), slot)
                : null;
        const actual = read ?? argument(tree, forms, scope, origin, stored);
        args.append(tree.types.add(actual));
    }
    return tree.types.run(args);
}

export function fieldStorage(tree: mut<Tree>, forms: Forms, owner: TypeId, index: uint32, storage: Type): Type {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null || !forms.layout.families.applied(owner)) {
        return storage;
    }
    const field = forms.program.field(forms.program.at(fields, index));
    const record = forms.layout.families.source.record(owner);
    const open = record === null ? field.declared : forms.program.types.argument(record.pattern, index);
    if (open === null || !forms.program.types.at(open).open) {
        return storage;
    }
    const slot = forms.layout.families.fieldSlot(owner, index);
    const value =
        slot === null ? argument(tree, forms, record === null ? null : owner, open, field.type) : parameter(slot);
    if (field.content.owned()) {
        return value;
    }
    let reference = new Type(storage.name, tree.types.add(value), null, null);
    reference.letter = storage.letter;
    reference.permanent = storage.permanent;
    return reference;
}

export function routineType(
    tree: mut<Tree>,
    page: Source,
    origin: TypeId | BindingRef,
    mode: PassingMode,
    whole: boolean,
): Type | null {
    const forms = new Forms(page.program, page.layout);
    const id = is<BindingRef>(origin) ? page.body.binding(origin).type : origin;
    if (!page.program.types.at(id).open) {
        return whole ? wholeType(tree, forms, id) : contentType(tree, forms, id, mode, false);
    }
    const body = page.body.id;
    const key = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
    const storage = is<BindingRef>(origin) ? page.bindingStorage(origin) : page.resultStorage(origin);
    const view =
        is<BindingRef>(origin) && mode.read() && is<Variable>(page.program.types.at(id).shape)
            ? readSubject(page, id)
            : null;
    const value = view ?? argument(tree, forms, key, id, storage);
    if (whole || page.layout.pointer(id, mode)) {
        return new Type(!whole && mode.mutable() ? "&mut" : "&", tree.types.add(value), null, null);
    }
    return value;
}

export function routineStorage(tree: mut<Tree>, page: Source, open: TypeId | null, id: TypeId, storage: Type): Type {
    const key = page.body.id;
    if (
        !is<Id<InstanceKey>>(key) ||
        !page.layout.families.generic(key) ||
        open === null ||
        !page.program.types.at(open).open
    ) {
        return storage;
    }
    const shape = page.program.types.at(open).shape;
    if (is<Variable>(shape) && page.layout.families.binder(page.program, key, open) === null) {
        return storage;
    }
    const value = argument(tree, new Forms(page.program, page.layout), key, open, id);
    return wrapped(tree, storage, value);
}

export function wrapped(tree: mut<Tree>, storage: Type, value: Type): Type {
    const source = storage.inner;
    const child = value.inner;
    if (storage.name === "Option" && value.name === "Option" && source !== null && child !== null) {
        const inner = tree.types.at(source);
        if (inner.name === "&" || inner.name === "&mut") {
            const address = new Type(inner.name, child, null, null);
            return new Type("Option", tree.types.add(address), null, null);
        }
        const present = tree.types.at(child);
        if (inner.actuals !== null && present.actuals !== null) {
            const applied = wrapped(tree, inner, present);
            return new Type("Option", tree.types.add(applied), null, null);
        }
    }
    if (storage.actuals !== null && value.actuals !== null) {
        let applied = storage;
        applied.actuals = value.actuals;
        applied.application = value.application;
        return applied;
    }
    return storage.name === "&" || storage.name === "&mut"
        ? new Type(storage.name, tree.types.add(value), null, null)
        : value;
}

export function variantStorage(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, storage: Type): Type {
    if (!forms.layout.families.applied(union)) {
        return storage;
    }
    const family = forms.layout.families.source.union(union);
    const member = family === null ? null : forms.layout.families.source.arm(family.pattern, union, arm);
    if (member === null || !forms.program.types.open(member)) {
        return storage;
    }
    const value = argument(tree, forms, union, member, arm);
    return wrapped(tree, storage, value);
}

function copyParameter(page: Source, key: InstanceId, use: Use): uint32 | null {
    if (!page.layout.families.generic(key)) {
        return null;
    }
    const open = page.body.expression(use.expression).type;
    const shape = page.program.types.at(open).shape;
    return is<Variable>(shape) ? page.layout.families.binder(page.program, key, open) : null;
}

export function copyUse(page: Source, use: Use, value: Id<Expression>): Cloned | null {
    const key = page.body.id;
    if (is<Id<InstanceKey>>(key)) {
        const position = copyParameter(page, key, use);
        if (position !== null) {
            const families: borrow<Families> = page.layout.families;
            const bound = families.bounds.copyBound(families.groups().instance(key), position);
            if (bound === null) {
                throw new Error("A generic copy has no declared obligation");
            }
            const kind: borrow<PublishedExpression> = page.body.expression(use.expression).kind;
            if (
                is<Read>(kind) &&
                is<BindingRef>(kind.root) &&
                page.body.binding(kind.root).mode.read() &&
                readSubject(page, page.body.expression(use.expression).type) !== null
            ) {
                return new Cloned(value, "to_owned");
            }
            return bound === "Clone" ? new Cloned(value, "") : null;
        }
    }
    const type = page.body.expression(use.expression).type;
    if (page.program.types.open(type)) {
        if (is<Id<InstanceKey>>(key) && page.layout.families.declaredCopy(key, type)) {
            return null;
        }
        return new Cloned(value, "");
    }
    if (page.layout.bitwise(type)) {
        return null;
    }
    if (page.program.types.storageKind(type).same(kindString)) {
        return new Cloned(value, "to_owned");
    }
    return cloneValue(page, type, value);
}

export function bindRoutine(tree: mut<Tree>, page: Source, item: mut<Routine>, id: InstanceId): void {
    const owner = receiver(page, id);
    if (!page.layout.families.generic(id)) {
        if (owner !== null && item.item.owner !== null) {
            item.application = owner.position;
            item.ownerActuals = typeArguments(tree, new Forms(page.program, page.layout), null, null, owner);
        }
        return;
    }
    const offset = ownerCount(page, id);
    const count = page.program.instance(id).application.actuals.count;
    item.predicates = predicates(tree, page, id, item.result.declared);
    item.parameters = parameters(tree, offset, count, page, true);
    if (owner === null) {
        return;
    }
    const retained = parameters(tree, 0, offset, page, false);
    const width = page.layout.families.width(page.program, owner);
    item.ownerParameters = retained;
    if (width > offset) {
        let slots = new IdList<Type>();
        if (retained !== null) {
            for (let i: uint32 = 0; i < retained.count; i += 1) {
                slots.append(tree.types.item(retained, i));
            }
        }
        for (let i = offset; i < width; i += 1) {
            slots.append(tree.types.add(parameter(count + i)));
        }
        item.ownerParameters = tree.types.run(slots);
    }
    if (width > offset || retained === null || retained.count !== width) {
        let args = new IdList<Type>();
        const forms = new Forms(page.program, page.layout);
        for (let i: uint32 = 0; i < width; i += 1) {
            const actual =
                i >= offset
                    ? parameter(count + i)
                    : page.layout.families.varying(id, i)
                      ? parameter(i)
                      : argument(tree, forms, null, null, page.layout.families.storageArgument(page.program, owner, i));
            args.append(tree.types.add(actual));
        }
        item.application = owner.position;
        item.ownerActuals = tree.types.run(args);
    }
}

export function ownerTypes(
    tree: mut<Tree>,
    page: Source,
    open: InstanceKey | null,
    id: InstanceId,
    inputs: Run<Expression>,
): Run<Type> | null {
    const type = receiver(page, id);
    if (type === null || (page.layout.families.generic(id) && inferred(tree, page, id, inputs, true))) {
        return null;
    }
    const key = page.body.id;
    const root = is<Id<InstanceKey>>(key) ? key : page.program.closure(key).owner;
    const scope = page.layout.families.generic(root) ? root : null;
    return typeArguments(tree, new Forms(page.program, page.layout), scope, open === null ? null : open.owner, type);
}

export function callTypes(
    tree: mut<Tree>,
    page: Source,
    open: InstanceKey | null,
    id: InstanceId,
    inputs: Run<Expression>,
): Run<Type> | null {
    if (!page.layout.families.generic(id)) {
        return null;
    }
    const actuals = page.program.instance(id).application.actuals;
    if (actuals.count === 0 || inferred(tree, page, id, inputs, false)) {
        return null;
    }
    const key = page.body.id;
    const root = is<Id<InstanceKey>>(key) ? key : page.program.closure(key).owner;
    const scope = page.layout.families.generic(root) ? root : null;
    const forms = new Forms(page.program, page.layout);
    let args = new IdList<Type>();
    const offset = ownerCount(page, id);
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        if (!page.layout.families.varying(id, offset + i)) {
            continue;
        }
        const origin = open === null ? null : page.program.types.argument(open.actuals, i);
        const type = argument(tree, forms, scope, origin, page.program.at(actuals, i));
        args.append(tree.types.add(type));
    }
    if (args.count() !== 0) {
        const first = page.layout.families.groups().instance(id);
        for (let i: uint32 = 0; i < offset + actuals.count; i += 1) {
            if (page.layout.families.bounds.addsRead(first, i)) {
                args.append(tree.types.add(new Type("_", null, null, null)));
            }
        }
    }
    return args.count() === 0 ? null : tree.types.run(args);
}

export function cloneValue(page: Source, type: TypeId, value: Id<Expression>): Cloned {
    const key = page.body.id;
    if (is<Id<InstanceKey>>(key) && page.layout.families.generic(key)) {
        return new Cloned(value, "");
    }
    const kind = page.program.types.storageKind(type);
    if (kind.same(kindNominal)) {
        const record = page.program.classLayout(type);
        return new Cloned(
            value,
            page.program.types.carrier(type) === null && (record === null || record.form.external === null)
                ? "clone"
                : "",
        );
    }
    return new Cloned(
        value,
        kind.same(kindString)
            ? "to_owned"
            : kind.same(kindUnion) || kind.same(kindList) || kind.same(kindArray)
              ? "clone"
              : "",
    );
}
