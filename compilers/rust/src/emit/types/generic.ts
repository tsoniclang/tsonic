import type { Program } from "@program/rows/program";
import { DirectField } from "../../tree/choices.js";
import { Cleanup } from "@core/storage/layout";
import { SelectedFunction, type Term } from "../../layout/bounds.js";
import type { Families } from "../../layout/definitions.js";
import type { Layout } from "../../layout/layout.js";
import { RustNames, typeWord } from "../../selection/names.js";
import { nullable, readRecord } from "../../layout/union.js";
import { optionalPayload } from "@program/types/type-contents";
import { Host } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { Cloned, Address, Field, Invoke, Load, Truth, Variable as Local } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import type { Expression } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { PairIndex } from "@base/identity/pair-index";
import type { ExternalId, InstanceId, InstanceKey } from "@core/storage/key";
import { ExpressionRef, type Point } from "@core/bodies/structure";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { sliceUnits } from "@platform/strings";
import type { Use } from "@program/targets/control/events";
import type { borrow } from "@platform/core";
import type { Definitions } from "@program/targets/definitions";
import { representation } from "../../layout/carrier.js";
import {
    kindArray,
    kindBlock,
    kindUnsafeCell,
    kindList,
    kindNominal,
    kindRecord,
    kindString,
    kindUnion,
} from "@types/domains/domains";
import { Variable, InterfaceType, type TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import { Forms, valueType, fieldType } from "./typing.js";

function parameter(index: uint32): Type {
    const letter = sliceUnits("TUVWXYZABCDEFGHIJKLMNOPQRS", index, index + 1);
    return new Type(letter === null ? concat("T", decimal(index)) : letter, null, null, null);
}

// Only an actual call to the explicit end trait requires a bound. Native
// destruction is available at every Rust type and imposes no requirement.
function endBound(layout: Layout, type: TypeId, ordered: boolean): string | null {
    if (!layout.ends(type) || (!ordered && layout.nativeEnd(type))) {
        return null;
    }
    const name = layout.releasing.throws(type) ? "tsonic_runtime::TryRelease" : "tsonic_runtime::Release";
    const executor = layout.releaseExecutor(type);
    return executor === null ? name : concat(name, concat("With<", concat(executor, ">")));
}

export function releaseArguments(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const families: borrow<Families> = forms.layout.families;
    const count = families.width(forms.program, owner);
    const declared = families.arity(forms.program, owner);
    let partial = count !== declared;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (families.fixedRelease(forms.program, owner, i)) {
            partial = true;
            break;
        }
    }
    if (!partial) {
        return null;
    }
    let actuals = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual =
            i >= declared || families.fixedRelease(forms.program, owner, i)
                ? argument(tree, forms, null, null, families.storageArgument(forms.program, owner, i))
                : parameter(i);
        actuals.append(tree.types.add(actual));
    }
    return tree.types.run(actuals);
}

export function releasePredicates(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null || forms.layout.nativeEnd(owner)) {
        return null;
    }
    let predicates = new IdList<Type>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        if (!forms.layout.families.nestedEnd(forms.program, owner, i)) {
            continue;
        }
        const field = forms.program.field(forms.program.at(fields, i));
        const name = endBound(forms.layout, field.type, true);
        if (name !== null) {
            let subject = argument(tree, forms, owner, field.declared, field.type);
            let bounds = new IdList<Type>();
            bounds.append(tree.types.add(new Type(name, null, null, null)));
            subject.declared = 0;
            subject.bounds = tree.types.run(bounds);
            predicates.append(tree.types.add(subject));
        }
    }
    return predicates.count() === 0 ? null : tree.types.run(predicates);
}

function witnessSlot(position: uint32, operation: uint32): string {
    return concat("End", decimal(position * 4 + operation));
}

function witnessedTrait(name: string, slot: string): string {
    return concat(name, concat("<", concat(slot, ">")));
}

export function releaseWitness(forms: Forms, owner: TypeId): string {
    const cleanup = forms.program.cleanup(owner);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook === null || forms.layout.nativeEnd(owner)) {
        return "";
    }
    const families: borrow<Families> = forms.layout.families;
    const first = families.groups.routine(hook);
    const count = families.arity(forms.program, owner);
    let result = "";
    for (let i: uint32 = 0; i < count; i += 1) {
        if (families.fixedRelease(forms.program, owner, i)) {
            continue;
        }
        for (let action: uint32 = 1; action <= 2; action += 1) {
            if (families.bounds.witnessed(first, i, action)) {
                result = concat(result, concat(witnessSlot(i, action), ","));
            }
        }
    }
    return result === "" ? "" : concat("(", concat(result, ")"));
}

export function releaseParameters(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const count = forms.layout.families.arity(forms.program, owner);
    const cleanup = forms.program.cleanup(owner);
    const hook = is<Cleanup>(cleanup) && !forms.layout.nativeEnd(owner) ? cleanup.hook : null;
    let slots = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (forms.layout.families.fixedRelease(forms.program, owner, i)) {
            continue;
        }
        let slot = parameter(i);
        const ordered = forms.layout.families.orderedStorage(forms.program, owner, i);
        const called = hook === null ? null : endOfParameter(forms.program, forms.layout, hook, i, true);
        if (called !== null) {
            slot.requirement = called;
        } else if (ordered || forms.program.types.kind(owner).same(kindUnion)) {
            const argument = forms.layout.families.argument(forms.program, owner, owner, i);
            slot.requirement = endBound(forms.layout, argument, ordered);
        }
        slots.append(tree.types.add(slot));
        if (hook !== null) {
            const first = forms.layout.families.groups.routine(hook);
            for (let action: uint32 = 1; action <= 2; action += 1) {
                if (forms.layout.families.bounds.witnessed(first, i, action)) {
                    slots.append(tree.types.add(new Type(witnessSlot(i, action), null, null, null)));
                }
            }
        }
    }
    return slots.count() === 0 ? null : tree.types.run(slots);
}

function endOfParameter(
    program: Program,
    layout: Layout,
    caller: InstanceId,
    position: uint32,
    explicit: boolean,
): string | null {
    const families: borrow<Families> = layout.families;
    const id = families.groups.routine(caller);
    if (!families.usesOwnerArgument(program, id, position)) {
        return null;
    }
    let result: string | null = null;
    for (let action: uint32 = 1; action <= 4; action += 1) {
        const supplied = families.bounds.requiredEnd(id, position, action);
        if (supplied !== null) {
            const name = endBound(layout, supplied, true);
            const witnessed = families.bounds.witnessed(id, position, action);
            if (name !== null && (explicit || !witnessed)) {
                const bound = witnessed ? witnessedTrait(name, witnessSlot(position, action)) : name;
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

function termType(tree: mut<Tree>, forms: Forms, term: Term, loans: mut<Quantifier>): Type {
    const slot = term.slot;
    if (slot !== null) {
        return parameter(slot);
    }
    if (term.count === 0) {
        const fixed = argument(tree, forms, null, null, term.type);
        return loans.bind(tree, fixed);
    }
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < term.count; i += 1) {
        const child = rowAt(forms.layout.families.bounds.arguments, term.first + i);
        const value = termType(tree, forms, child, loans);
        args.append(tree.types.add(value));
    }
    const kind = forms.program.types.kind(term.type);
    if (kind.same(kindList) || optionalPayload(forms.program, term.type) !== null) {
        return new Type(kind.same(kindList) ? "Vec" : "Option", args.at(0), null, null);
    }
    const actuals = tree.types.run(args);
    const applied = application(tree, forms, term.type, actuals);
    const value = loans.bind(tree, applied);
    return kind.same(kindUnion) && nullable(forms.program, term.type)
        ? new Type("Option", tree.types.add(value), null, null)
        : value;
}

function predicateTrait(tree: mut<Tree>, forms: Forms, index: uint32, loans: mut<Quantifier>): Type {
    const bound = rowAt(forms.layout.families.bounds.clauses, index);
    const key = bound.witness;
    if (is<SelectedFunction>(key)) {
        const word = rowAt(forms.layout.structs.selectors, key.group);
        return new Type(concat("crate::tsonic_types::", word), null, null, null);
    }
    const witness = rowAt(forms.layout.families.bounds.witnesses, key);
    const head = forms.program.types.at(witness.requirement.contract).shape;
    if (!is<InterfaceType>(head)) {
        throw new Error("Missing interface of Rust bound");
    }
    const path = concat("crate::tsonic_types::", rowAt(forms.layout.structs.contracts, key));
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    if (head.actuals.count !== 0) {
        let args = new IdList<Type>();
        for (let j: uint32 = 0; j < head.actuals.count; j += 1) {
            const term = rowAt(forms.layout.families.bounds.arguments, bound.first + j);
            const item = termType(tree, forms, term, loans);
            args.append(tree.types.add(item));
        }
        trait.actuals = tree.types.run(args);
    }
    return trait;
}

// Witnesses on receiver arguments must be bound by the method. Rust
// rejects them as unconstrained parameters of an inherent impl.
function operationSlots(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>, mode: uint32): void {
    const families: borrow<Families> = page.layout.families;
    const key = families.groups.routine(id);
    const count = ownerCount(page, id) + page.program.instance(id).application.actuals.count;
    for (let i: uint32 = 0; i < count; i += 1) {
        for (let action: uint32 = 1; action <= 2; action += 1) {
            if (!families.bounds.witnessed(key, i, action)) {
                continue;
            }
            const word = witnessSlot(i, action);
            if (mode === 0) {
                let subject = parameter(i);
                const name = action === 1 ? "tsonic_runtime::Release" : "tsonic_runtime::TryRelease";
                let bounds = new IdList<Type>();
                bounds.append(tree.types.add(new Type(witnessedTrait(name, word), null, null, null)));
                subject.bounds = tree.types.run(bounds);
                rows.append(tree.types.add(subject));
            } else {
                rows.append(tree.types.add(new Type(mode === 1 ? word : "_", null, null, null)));
            }
        }
    }
}

function predicates(tree: mut<Tree>, page: Source, id: InstanceId, start: uint32): Run<Type> | null {
    let rows = new IdList<Type>();
    operationSlots(tree, page, id, rows, 0);
    const forms = new Forms(page.program, page.layout);
    for (let i: uint32 = 0; i < rowCount(page.layout.families.bounds.clauses); i += 1) {
        const bound = rowAt(page.layout.families.bounds.clauses, i);
        if (!bound.routine.same(id)) {
            continue;
        }
        let earlier = false;
        for (let j: uint32 = 0; j < i; j += 1) {
            if (page.layout.families.bounds.sameSubject(i, j)) {
                earlier = true;
                break;
            }
        }
        if (earlier) {
            continue;
        }
        let loans = new Quantifier(start);
        let subject = termType(tree, forms, bound.subject, loans);
        let traits = new IdList<Type>();
        for (let j = i; j < rowCount(page.layout.families.bounds.clauses); j += 1) {
            if (page.layout.families.bounds.sameSubject(i, j)) {
                const trait = predicateTrait(tree, forms, j, loans);
                traits.append(tree.types.add(trait));
            }
        }
        subject.bounds = tree.types.run(traits);
        subject.declared = loans.next - start;
        rows.append(tree.types.add(subject));
    }
    return rows.count() === 0 ? null : tree.types.run(rows);
}

function parameters(
    tree: mut<Tree>,
    offset: uint32,
    count: uint32,
    requirements: PairIndex | null,
    page: Source | null,
): Run<Type> | null {
    if (count === 0) {
        return null;
    }
    let rows = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (page !== null) {
            const key = page.body.id;
            if (!is<Id<InstanceKey>>(key) || !page.layout.families.varying(key, offset + i)) {
                continue;
            }
        }
        let slot = parameter(offset + i);
        if (requirements !== null) {
            if (requirements.lookup(offset + i, 1) !== null) {
                slot.requirement = "Copy";
            } else if (requirements.lookup(offset + i, 2) !== null) {
                slot.requirement = "Clone";
            }
        }
        if (page !== null) {
            const key = page.body.id;
            if (is<Id<InstanceKey>>(key)) {
                const release = endOfParameter(page.program, page.layout, key, offset + i, false);
                if (release !== null) {
                    const prior = slot.requirement;
                    slot.requirement = prior === null ? release : concat(prior, concat(" + ", release));
                }
            }
        }
        rows.append(tree.types.add(slot));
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

export function structParameters(tree: mut<Tree>, count: uint32): Run<Type> | null {
    return parameters(tree, 0, count, null, null);
}

function ownerCount(page: Source, id: InstanceId): uint32 {
    const owner = page.program.instance(id).application.owner;
    return owner === null ? 0 : page.layout.families.arity(page.program, owner);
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
    if (owner === null || pattern === null || forms.layout.families.source.external(id) === null) {
        return storage;
    }
    const count = member.signature.inputs.count;
    const offset: uint32 = member.signature.receiver ? 1 : 0;
    if (position < offset || (position === count && !member.signature.receiver)) {
        let applied = new Type(forms.layout.structs.path(owner), null, null, null);
        applied.actuals = structParameters(tree, forms.program.types.argumentCount(owner));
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

function argument(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    if (open !== null) {
        const shape = forms.program.types.at(open).shape;
        if (is<Variable>(shape) && !shape.asked) {
            const slot = parameterSlot(forms, scope, shape, open);
            if (slot !== null) {
                return parameter(slot);
            }
        }
        const kind = forms.program.types.kind(open);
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
            const extent = forms.program.types.size(forms.program.types.extent(id));
            return new Type("", tree.types.add(element), extent, null);
        }
        if (kind.same(kindList)) {
            const child = argument(
                tree,
                forms,
                scope,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            return new Type("Vec", tree.types.add(child), null, null);
        }
        if (kind.same(kindBlock) || kind.same(kindUnsafeCell)) {
            const carrier = forms.program.types.carrier(id);
            if (carrier !== null) {
                const child = argument(tree, forms, scope, forms.program.types.argument(open, 0), carrier.element);
                const block = representation(tree, carrier, forms.program.types.kind(carrier.element), child, false);
                if (block !== null) {
                    return block;
                }
            }
            throw new Error("Missing Rust block element");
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
    const value = valueType(tree, forms, id);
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
            if (origin !== null && forms.program.types.open(origin) && field.name === "&") {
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
        const actual = argument(
            tree,
            forms,
            scope,
            origin,
            forms.layout.families.storageArgument(forms.program, id, i),
        );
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
    const member = family === null ? null : forms.layout.families.source.arm(family.pattern, arm);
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
    const open = page.written().expression(use.expression).type;
    const shape = page.program.types.at(open).shape;
    return is<Variable>(shape) ? page.layout.families.binder(page.program, key, open) : null;
}

export function copyUse(page: Source, use: Use, value: Id<Expression>): Cloned | null {
    const key = page.body.id;
    if (is<Id<InstanceKey>>(key)) {
        const position = copyParameter(page, key, use);
        if (position !== null) {
            return page.layout.families.needsClone(key, position) ? new Cloned(value, "") : null;
        }
    }
    const type = page.body.expression(use.expression).type;
    if (page.layout.bitwise(type)) {
        return null;
    }
    if (page.program.types.storageKind(type).same(kindString)) {
        return new Cloned(value, "to_owned");
    }
    return cloneValue(page, type, value);
}

export function requireCopy(requirements: mut<PairIndex>, page: Source, use: Use): void {
    const key = page.body.id;
    if (is<Id<InstanceKey>>(key)) {
        const position = copyParameter(page, key, use);
        if (position !== null) {
            requirements.insert(position, page.layout.families.needsClone(key, position) ? 2 : 1, 1);
        }
    }
}

export function bindRoutine(
    tree: mut<Tree>,
    requirements: mut<PairIndex>,
    page: Source,
    item: mut<Routine>,
    id: InstanceId,
): void {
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
    const ordinary = parameters(tree, offset, count, requirements, page);
    let method = new IdList<Type>();
    if (ordinary !== null) {
        for (let i: uint32 = 0; i < ordinary.count; i += 1) {
            method.append(tree.types.item(ordinary, i));
        }
    }
    operationSlots(tree, page, id, method, 1);
    item.parameters = method.count() === 0 ? null : tree.types.run(method);
    if (owner === null) {
        return;
    }
    const retained = parameters(tree, 0, offset, requirements, page);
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

// A typed place or scalar fixes its own type without the callee's help.
// Contextual constructors such as None and an empty Vec do not.
function determines(tree: Tree, id: Id<Expression>): boolean {
    const value = tree.expressionAt(id);
    if (is<Address>(value)) {
        return determines(tree, value.place);
    }
    if (is<Load>(value)) {
        return value.safe && determines(tree, value.pointer);
    }
    if (is<Field>(value)) {
        return is<DirectField>(value.storage);
    }
    return is<Literal | Truth | Local | Invoke>(value);
}

function constrains(forms: Forms, id: InstanceId, open: TypeId, closed: TypeId, slot: uint32): boolean {
    const shape = forms.program.types.at(open).shape;
    if (is<Variable>(shape)) {
        const position = forms.layout.families.binder(forms.program, id, open);
        return position !== null && position === slot;
    }
    const kind = forms.program.types.kind(open);
    const payload = optionalPayload(forms.program, open);
    if (payload !== null) {
        const value = optionalPayload(forms.program, closed);
        return value !== null && constrains(forms, id, payload, value, slot);
    }
    if (
        !kind.same(kindList) &&
        !kind.same(kindBlock) &&
        !(
            (kind.same(kindNominal) || kind.same(kindRecord) || kind.same(kindUnion)) &&
            forms.layout.families.applied(closed)
        )
    ) {
        return false;
    }
    const count = forms.layout.families.arity(forms.program, closed);
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = forms.layout.families.argument(forms.program, closed, open, i);
        const actual = forms.layout.families.argument(forms.program, closed, closed, i);
        if (constrains(forms, id, child, actual, slot)) {
            return true;
        }
    }
    return false;
}

function inferred(tree: Tree, page: Source, id: InstanceId, inputs: Run<Expression>, forOwner: boolean): boolean {
    const body = page.layout.selection.body(id.position, new Host());
    const offset: uint32 = body.signature.receiver === null ? 0 : 1;
    const size = rowCount(body.signature.parameters);
    if (size + offset !== inputs.count) {
        return false;
    }
    const width = ownerCount(page, id);
    const start: uint32 = forOwner ? 0 : width;
    const count = forOwner ? width : page.program.instance(id).application.actuals.count;
    const forms = new Forms(page.program, page.layout);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (!page.layout.families.varying(id, start + slot)) {
            if (forOwner) {
                return false;
            }
            continue;
        }
        let found = false;
        for (let i: uint32 = 0; i < size; i += 1) {
            const parameter = body.binding(rowAt(body.signature.parameters, i));
            const open = parameter.declared;
            if (
                open !== null &&
                constrains(forms, id, open, parameter.type, start + slot) &&
                determines(tree, tree.expressions.item(inputs, offset + i))
            ) {
                found = true;
                break;
            }
        }
        if (!found) {
            return false;
        }
    }
    return true;
}

export function ownerTypes(
    tree: mut<Tree>,
    page: Source,
    point: Point,
    id: InstanceId,
    inputs: Run<Expression>,
): Run<Type> | null {
    const type = receiver(page, id);
    if (type === null || (page.layout.families.generic(id) && inferred(tree, page, id, inputs, true))) {
        return null;
    }
    const key = page.body.id;
    const node = point.node;
    const shared = is<Id<InstanceKey>>(key) && page.layout.families.generic(key);
    const open =
        shared && is<Id<InstanceKey>>(key) && is<ExpressionRef>(node)
            ? page.layout.families.source.call(key, node)
            : null;
    const scope = shared && is<Id<InstanceKey>>(key) ? key : null;
    return typeArguments(tree, new Forms(page.program, page.layout), scope, open === null ? null : open.owner, type);
}

export function callTypes(
    tree: mut<Tree>,
    page: Source,
    point: Point,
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
    const node = point.node;
    const shared = is<Id<InstanceKey>>(key) && page.layout.families.generic(key);
    const open =
        shared && is<Id<InstanceKey>>(key) && is<ExpressionRef>(node)
            ? page.layout.families.source.call(key, node)
            : null;
    const scope = shared && is<Id<InstanceKey>>(key) ? key : null;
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
        operationSlots(tree, page, id, args, 2);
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
