import type { Contract } from "@program/targets/needs/range";
import type { PairIndex } from "@base/identity/pair-index";
import type { Need } from "@program/targets/needs/need";
import { releaseMethod } from "../../tree/routine.js";
import { contractRead } from "../../layout/union.js";
import { readSelector } from "../../layout/questions.js";
import type { PublishedExpression } from "@program/targets/control/bodies";
import { Read } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { Program } from "@program/rows/program";
import { routineSubject } from "@program/targets/parameters/subject";
import { familyBound } from "./constructors.js";
import { inferred, ownerCount } from "./inference.js";
import { scalarType } from "../../layout/shape.js";
import { type Term } from "../../layout/bounds.js";
import type { Families } from "../../layout/definitions.js";
import type { Layout } from "../../layout/layout.js";
import { nullable, tagged } from "../../layout/union.js";
import { optionalPayload } from "@program/types/type-contents";
import { rowAt, rowCount } from "@platform/list";
import { Cloned, type Expression } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { RequirementKey, OverloadKey, type ExternalId, type InstanceId, type InstanceKey } from "@core/storage/key";
import { Error, is, type mut, type uint32, type borrow } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import { kindArray, kindUInt32, kindList, kindNominal, kindString, kindUnion } from "@types/domains/domains";
import { Variable, InterfaceType, type PassingMode, type TypeId } from "@types/rows/type-rows";
import { contractExecutor } from "../../layout/driver.js";
import { concat, decimal } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import {
    Forms,
    contentType,
    fieldType,
    wholeType,
    parameter,
    readParameter,
    readType,
    argument,
    nominalApplication,
    typeArguments,
    wrapped,
} from "./typing.js";

// Only an actual call to the explicit end trait requires a bound. Native
// destruction is available at every Rust type and imposes no requirement.
export function endBound(layout: Layout, type: TypeId, ordered: boolean): string | null {
    if (!layout.ends(type) || (!ordered && layout.nativeEnd(type))) {
        return null;
    }
    return operationBound(layout, ordered && layout.nativeEnd(type) ? 1 : layout.families.ends.operation(type));
}

export function operationBound(layout: Layout, operation: uint32): string | null {
    if (operation === 0) {
        return null;
    }
    const takesDriver = operation > 2;
    const name = releaseMethod(operation === 2 || operation === 4, takesDriver).trait;
    if (!takesDriver) {
        return name;
    }
    const executor = layout.executorPath();
    if (executor === null) {
        throw new Error("A selected release needs a caller executor");
    }
    return concat(name, concat("<", concat(executor, ">")));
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
    const applied = nominalApplication(tree, forms, term.type, actuals);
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
    let args = new IdList<Type>();
    if (count !== 0) {
        for (let j: uint32 = 0; j < count; j += 1) {
            const term = rowAt(forms.layout.families.bounds.arguments, bound.first + j);
            const role = witness.requirement;
            const read = is<RequirementKey>(role) && contractRead(forms.program, role.contract, j);
            const view =
                read && term.slot !== null ? readType(forms.layout.families.bounds, bound.routine, term.slot) : null;
            const item =
                read && term.slot === null && forms.program.types.kind(term.type).same(kindString)
                    ? new Type("str", null, null, null)
                    : (view ?? termType(tree, forms, term, loans, true));
            args.append(tree.types.add(item));
        }
    }
    const families: borrow<Families> = forms.layout.families;
    if (!families.disposals.driven(bound.routine)) {
        const used: borrow<PairIndex> = families.bounds.called;
        for (let i: uint32 = 0; i < used.count(); i += 1) {
            if (used.leftAt(i) !== index) {
                continue;
            }
            const member = used.rightAt(i);
            const contract: borrow<Contract | null> = families.requirements.range(new Id<Need>(member)).contract;
            if (contract !== null && contractExecutor(forms.layout.selection, contract)) {
                trait.bindsContext = true;
                const name = concat("Context", concat(decimal(member), "<'ctx> = ()"));
                args.append(tree.types.add(new Type(name, null, null, null)));
            }
        }
    }
    if (args.count() !== 0) {
        trait.actuals = tree.types.run(args);
    }
    return trait;
}

export function contextOfMember(tree: mut<Tree>, forms: Forms, index: uint32, name: string): Type {
    const clause = rowAt(forms.layout.families.bounds.clauses, index);
    const subject = predicateArgument(tree, forms, clause.subject);
    let loans = new Quantifier(0);
    const trait = predicateTrait(tree, forms, index, loans);
    const left = tree.types.add(subject);
    const right = tree.types.add(trait);
    let result = new Type(name, left, null, right);
    result.qualified = true;
    return result;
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

export function readSubject(page: Source, type: TypeId): Type | null {
    const owner = page.body.id;
    const id = is<Id<InstanceKey>>(owner) ? owner : page.program.closure(owner).owner;
    const position = page.layout.families.binder(page.program, id, type);
    return position === null
        ? null
        : readType(page.layout.families.bounds, page.layout.families.groups().instance(id), position);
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

// A local projection describes this method, not all uses of its receiver.
// Rust also tracks trait use in method predicates separately from impl bounds.
function methodRoute(families: Families, id: InstanceId, position: uint32): boolean {
    const first = families.groups().instance(id);
    return families.bounds.routed(first, position, 1) || families.bounds.routed(first, position, 2);
}

export function endPredicates(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    const count = ownerCount(page, id);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!methodRoute(page.layout.families, id, i)) {
            continue;
        }
        const bound = endOfParameter(page.layout, id, i);
        if (bound !== null) {
            let slot = parameter(i);
            let traits = new IdList<Type>();
            traits.append(tree.types.add(new Type(bound, null, null, null)));
            slot.bounds = tree.types.run(traits);
            rows.append(tree.types.add(slot));
        }
    }
}

function parameters(tree: mut<Tree>, offset: uint32, count: uint32, page: Source, method: boolean): Run<Type> | null {
    const body = page.body.id;
    const key = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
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
            const storedOwner =
                owner !== null && position < subject.offset ? families.groups().type(owner).position : null;
            if (
                families.bounds.unsized(first, position) ||
                (storedOwner !== null && families.fieldReads.unsized(storedOwner, position))
            ) {
                slot.requirement = "?Sized";
            } else if (
                families.bounds.projectsRead(first, position) ||
                (storedOwner !== null && families.fieldReads.projects(storedOwner, position))
            ) {
                const bound = concat("crate::tsonic_types::", page.layout.structs.readForm);
                const prior = slot.requirement;
                slot.requirement = prior === null ? bound : concat(prior, concat(" + ", bound));
            }
            slot.requirement = familyBound(
                new Forms(page.program, page.layout),
                subject.actual(page.program, position),
                slot.requirement,
            );
            const release =
                !method && methodRoute(families, key, position) ? null : endOfParameter(page.layout, key, position);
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
            const owner = subject.owner;
            if (families.bounds.addsRead(first, i) && (owner === null || families.readSlot(owner, i) === null)) {
                let view = readParameter(i);
                view.requirement = "?Sized";
                rows.append(tree.types.add(view));
            }
        }
    }
    return rows.count() === 0 ? null : tree.types.run(rows);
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
        const source = forms.layout.families.readOwner(owner, i);
        let slot = source === null ? parameter(i) : readParameter(source);
        slot.constDomain = constDomain(forms.program, actual);
        slot.requirement =
            (is<InterfaceType>(head) && contractRead(forms.program, owner, i)) || forms.layout.pointerView(owner, i)
                ? "?Sized"
                : forms.layout.families.bounds.cellBound(forms.layout.families.groups().type(owner), i);
        if (forms.layout.families.fieldReads.projects(forms.layout.families.groups().type(owner).position, i)) {
            slot.requirement = concat("crate::tsonic_types::", forms.layout.structs.readForm);
        }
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

export function fieldStorage(tree: mut<Tree>, forms: Forms, owner: TypeId, index: uint32): Type | null {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null || !forms.layout.families.applied(owner)) {
        return fieldType(tree, forms, owner, index);
    }
    const field = forms.program.field(forms.program.at(fields, index));
    const record = forms.layout.families.source.record(owner);
    const open = record === null ? field.declared : forms.program.types.argument(record.pattern, index);
    if (open === null || !forms.program.types.at(open).open) {
        return fieldType(tree, forms, owner, index);
    }
    const slot = forms.layout.families.fieldSlot(owner, index);
    const value = slot === null ? argument(tree, forms, owner, open, field.type) : parameter(slot);
    if (field.content.owned()) {
        return value;
    }
    const storage = fieldType(tree, forms, owner, index);
    if (storage === null) {
        return null;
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
    if (!whole && mode.read() && optionalPayload(page.program, id) !== null && value.name === "Option") {
        const child = value.inner;
        const payload = optionalPayload(page.program, id);
        if (child !== null && payload !== null && page.layout.pointer(payload, mode)) {
            const address = new Type("&", child, null, null);
            return new Type("Option", tree.types.add(address), null, null);
        }
        return value;
    }
    // Preserve the selected loan enum and its lifetime. Only its type
    // arguments belong to the written scope. Joined arms use their own
    // associated payload and have no such view.
    if (
        !whole &&
        mode.read() &&
        tagged(page.program, id) &&
        page.layout.families.joins.lookup(page.program, key, id) === null
    ) {
        const loan = contentType(tree, forms, storage, mode, false);
        if (loan === null || !page.layout.families.applied(storage)) {
            return loan;
        }
        return wrapped(tree, loan, value);
    }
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

export function arrowArguments(tree: mut<Tree>, page: Source, declaration: boolean): Run<Type> | null {
    const body = page.body.id;
    const key = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
    const families: borrow<Families> = page.layout.families;
    if (!families.generic(key)) {
        return null;
    }
    const group = families.groups().instance(key);
    const definition = families.written.at(group);
    let uses = false;
    for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
        const index = families.bounds.operands.lookup(group.position, i);
        if (index !== null && rowAt(families.bounds.arguments, index).varies) {
            uses = true;
            break;
        }
    }
    if (!uses) {
        return null;
    }
    const subject = routineSubject(page.program, page.layout.selection, key);
    const slots = parameters(tree, 0, subject.count, page, true);
    if (declaration || slots === null) {
        return slots;
    }
    let values = new IdList<Type>();
    for (let i: uint32 = 0; i < slots.count; i += 1) {
        const slot = tree.types.at(tree.types.item(slots, i));
        values.append(tree.types.add(new Type(slot.name, null, null, null)));
    }
    return tree.types.run(values);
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
            const source = page.layout.families.readOwner(owner, i);
            let extra = source === null ? parameter(count + i) : readParameter(source);
            if (source !== null) {
                extra.requirement = "?Sized";
            }
            slots.append(tree.types.add(extra));
        }
        item.ownerParameters = tree.types.run(slots);
    }
    if (width > offset || retained === null || retained.count !== width) {
        let args = new IdList<Type>();
        const forms = new Forms(page.program, page.layout);
        for (let i: uint32 = 0; i < width; i += 1) {
            const source = page.layout.families.readOwner(owner, i);
            const actual =
                source !== null
                    ? readParameter(source)
                    : i >= offset
                      ? parameter(count + i)
                      : page.layout.families.varying(id, i)
                        ? parameter(i)
                        : argument(
                              tree,
                              forms,
                              null,
                              null,
                              page.layout.families.storageArgument(page.program, owner, i),
                          );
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
            const owner = receiver(page, id);
            if (
                page.layout.families.bounds.addsRead(first, i) &&
                (owner === null || page.layout.families.readSlot(owner, i) === null)
            ) {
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
