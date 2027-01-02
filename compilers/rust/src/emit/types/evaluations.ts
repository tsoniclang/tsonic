import type { Contract } from "@program/targets/needs/range";
import type { StructNames } from "../../layout/class.js";
import { Term } from "../../layout/bounds.js";
import { FromCaller, Built, type Supplier, type TestAnswer } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import {
    Choice,
    Constant as LiteralNeed,
    End,
    type Fact,
    type RequirementId,
    type Need,
} from "@program/targets/needs/need";
import type { TypeId } from "@types/rows/type-rows";
import { smallLiteral } from "../../tree/literal.js";
import { type Constant, type ConstantId, StaticConstant, TypeKeyConstant } from "@core/storage/constant";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { Computed, SymbolicLiteral } from "@program/targets/control/events";
import type { Evaluation } from "@program/targets/needs/evaluations";
import { concat, decimal } from "../../platform/format.js";
import { callerArgument, contractExecutor } from "../../layout/driver.js";
import { Global, Builtin, Field, Tuple, type Expression } from "../../tree/expression.js";
import { Disposal, Trait, type TraitMethod } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import type { Source } from "../frame/source.js";
import { constant } from "../values/constant.js";
import { contextOfMember, constDomain, predicateArgument, scalarName, operationBound } from "./generic.js";
import { parameter, Forms, nativeArgument, valueType } from "./typing.js";
import type { Families } from "../../layout/definitions.js";
import type { OpenNumber } from "@types/builtins/open-numbers";
import { lengthValue, writtenNumber } from "../values/number.js";
import { kindUInt32 } from "@types/domains/domains";

function unit(): Type {
    return new Type("()", null, null, null);
}

// Shared has proved equality of answers for equal tuples. Emit one impl for
// the tuple, regardless of how often the surrounding declaration was applied.
function implementations(tree: mut<Tree>, forms: Forms, evaluation: Evaluation, name: string): boolean {
    const result = valueType(tree, forms, evaluation.value.type);
    if (result === null) {
        return false;
    }
    let empty = new IdList<TraitMethod>();
    const methods = tree.methods.run(empty);
    let declaration = new Trait(name, null, methods, null);
    declaration.constantType = result;
    let slots = new IdList<Type>();
    for (let i: uint32 = 0; i < evaluation.parameters.count(); i += 1) {
        let slot = parameter(i);
        slot.constDomain = constDomain(forms.program, evaluation.parameters.at(i));
        slots.append(tree.types.add(slot));
    }
    if (slots.count() !== 0) {
        declaration.parameters = tree.types.run(slots);
    }
    tree.items.add(declaration);
    let prefixes = new PairIndex();
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(evaluation.rows); i += 1) {
        const row = rowAt(evaluation.rows, i);
        const answer = row.result;
        if (!is<Id<Constant>>(answer)) {
            continue;
        }
        let tuple: uint32 = 0;
        for (let j: uint32 = 0; j < row.actuals.count(); j += 1) {
            const next = prefixes.count() + 1;
            tuple = prefixes.insert(tuple, row.actuals.at(j).position, next) ?? next;
        }
        if (seen.insert(tuple, 0, 1) !== null) {
            continue;
        }
        let implementation = new Trait(name, unit(), methods, null);
        let args = new IdList<Type>();
        for (let j: uint32 = 0; j < row.actuals.count(); j += 1) {
            const actual = nativeArgument(tree, forms, row.actuals.at(j));
            if (actual === null) {
                return false;
            }
            args.append(tree.types.add(actual));
        }
        if (args.count() !== 0) {
            implementation.parameters = tree.types.run(args);
        }
        const value = constant(tree, forms, answer);
        if (value === null) {
            return false;
        }
        implementation.constantType = result;
        implementation.constantValue = value;
        tree.items.add(implementation);
    }
    return true;
}

function identities(tree: mut<Tree>, forms: Forms, name: string): boolean {
    const table: borrow<Requirements> = forms.layout.families.requirements;
    const inputs = table.supplied();
    let empty = new IdList<TraitMethod>();
    const methods = tree.methods.run(empty);
    const output = new Type("u32", null, null, null);
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        const row = rowAt(inputs, i);
        if (row.excluded !== null || row.need.position >= table.declared().count()) {
            continue;
        }
        const fact: borrow<Fact> = table.need(row.need).fact;
        if (!is<LiteralNeed>(fact) || !fact.identity || forms.program.types.open(row.term)) {
            continue;
        }
        if (seen.insert(row.term.position, 0, 1) !== null) {
            continue;
        }
        if (seen.count() === 1) {
            let declaration = new Trait(name, null, methods, null);
            let slots = new IdList<Type>();
            slots.append(tree.types.add(parameter(0)));
            declaration.parameters = tree.types.run(slots);
            declaration.constantType = output;
            tree.items.add(declaration);
        }
        const actual = nativeArgument(tree, forms, row.term);
        if (actual === null) {
            return false;
        }
        let implementation = new Trait(name, unit(), methods, null);
        let args = new IdList<Type>();
        args.append(tree.types.add(actual));
        implementation.parameters = tree.types.run(args);
        implementation.constantType = output;
        implementation.constantValue = tree.expressions.add(smallLiteral(output, row.term.position));
        tree.items.add(implementation);
    }
    return true;
}

// Implement the operation once for a physical type and failure convention.
function disposalTraits(tree: mut<Tree>, forms: Forms): boolean {
    const families: borrow<Families> = forms.layout.families;
    const executor = forms.layout.executorPath();
    if (!families.disposals.any()) {
        return true;
    }
    if (executor === null) {
        throw new Error("A task disposal requires a selected driver");
    }
    const names: borrow<StructNames> = forms.layout.structs;
    const rows = families.requirements.supplied();
    let seen = new PairIndex();
    let empty = new IdList<TraitMethod>();
    const methods = tree.methods.run(empty);
    let declared = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const index = row.need.position;
        const answer: borrow<TestAnswer | null> = row.test;
        if (
            row.excluded !== null ||
            answer === null ||
            !families.disposals.transfers(index) ||
            forms.program.types.open(row.term)
        ) {
            continue;
        }
        const detach = answer.constant;
        if (detach === null) {
            throw new Error("A closed disposal has no task answer");
        }
        const fails = families.disposals.fails(index);
        const kind: uint32 = fails ? 1 : 0;
        if (seen.insert(row.term.position, kind, 1) !== null) {
            continue;
        }
        const name = fails ? names.tryDispose : names.dispose;
        if (declared.insert(kind, 0, 1) === null) {
            let declaration = new Trait(name, null, methods, null);
            let slots = new IdList<Type>();
            slots.append(tree.types.add(parameter(0)));
            declaration.parameters = tree.types.run(slots);
            declaration.disposal = new Disposal(false, 0, fails, executor);
            tree.items.add(declaration);
        }
        const actual = nativeArgument(tree, forms, row.term);
        if (actual === null) {
            return false;
        }
        let implementation = new Trait(name, unit(), methods, null);
        let args = new IdList<Type>();
        args.append(tree.types.add(actual));
        implementation.parameters = tree.types.run(args);
        const operation: uint32 = detach ? 0 : families.ends.operation(row.term);
        implementation.disposal = new Disposal(detach, operation, fails, executor);
        tree.items.add(implementation);
    }
    return true;
}

function disposalName(page: Forms, index: uint32): string {
    const names: borrow<StructNames> = page.layout.structs;
    return concat(
        "crate::tsonic_types::",
        page.layout.families.disposals.fails(index) ? names.tryDispose : names.dispose,
    );
}

function disposalTrait(tree: mut<Tree>, page: Forms, index: uint32, term: Term): Type {
    const path = disposalName(page, index);
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    const value = predicateArgument(tree, page, appliedOperand(page, index, term));
    let args = new IdList<Type>();
    args.append(tree.types.add(value));
    trait.actuals = tree.types.run(args);
    return trait;
}

// A context component belongs to a particular requirement, not just
// to a need. One call may reach the same need at two different types.
function component(forms: Forms, group: InstanceId, i: uint32): boolean {
    const families: borrow<Families> = forms.layout.families;
    const row = families.requirements.at(families.written.at(group).requirements.at(i));
    if (families.disposals.transfers(row.need.position)) {
        return true;
    }
    if (families.bounds.memberClauses.lookup(group.position, i) === null) {
        return false;
    }
    const contract: borrow<Contract | null> = families.requirements.range(row.need).contract;
    return contract !== null && contractExecutor(forms.layout.selection, contract);
}

export function contexts(tree: mut<Tree>, forms: Forms, id: InstanceId, named: boolean): Type | null {
    const families: borrow<Families> = forms.layout.families;
    const group = families.groups().instance(id);
    if (!families.disposals.conditional(group)) {
        return null;
    }
    const definition = families.written.at(group);
    const life = named ? "<'ctx>" : "<'_>";
    let result: Type | null = null;
    let left = definition.requirements.count();
    while (left !== 0) {
        left -= 1;
        if (!component(forms, group, left)) {
            continue;
        }
        const row = families.requirements.at(definition.requirements.at(left));
        const clause = families.bounds.memberClauses.lookup(group.position, left);
        let context: Type;
        if (clause !== null) {
            const member = concat("Context", concat(decimal(row.need.position), life));
            context = contextOfMember(tree, forms, clause, member);
        } else {
            const index = families.bounds.operands.lookup(group.position, left);
            if (index === null) {
                throw new Error("Missing operand of a disposal context");
            }
            const actual = rowAt(families.bounds.arguments, index);
            const trait = disposalTrait(tree, forms, row.need.position, actual);
            const head = tree.types.add(unit());
            const bound = tree.types.add(trait);
            context = new Type(concat("Context", life), head, null, bound);
            context.qualified = true;
        }
        if (result === null) {
            result = context;
        } else {
            let pair = new IdList<Type>();
            pair.append(tree.types.add(context));
            pair.append(tree.types.add(result));
            let product = new Type("tuple", null, null, null);
            product.actuals = tree.types.run(pair);
            result = product;
        }
    }
    return result;
}

// A mixed caller already holds each required projection. A concrete
// driver can lend either the driver or unit via the associated type.
function contextInput(
    tree: mut<Tree>,
    page: Source,
    requirement: RequirementId | null,
    driver: boolean,
): Id<Expression> {
    let inputs = new IdList<Expression>();
    if (!driver) {
        const empty = tree.expressions.run(inputs);
        return tree.expressions.add(new Tuple(empty));
    }
    callerArgument(tree, inputs, false);
    const families: borrow<Families> = page.layout.families;
    const id = page.body.id;
    if (
        requirement !== null &&
        is<Id<InstanceKey>>(id) &&
        families.disposals.conditional(families.groups().instance(id))
    ) {
        const definition = families.written.at(id);
        let count: uint32 = 0;
        let position: uint32 | null = null;
        for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
            if (component(new Forms(page.program, page.layout), families.groups().instance(id), i)) {
                if (definition.requirements.at(i).same(requirement)) {
                    position = count;
                }
                count += 1;
            }
        }
        if (position === null) {
            throw new Error("Missing forwarded disposal requirement");
        }
        let value = inputs.at(0);
        for (let i: uint32 = 0; i < position; i += 1) {
            value = tree.expressions.add(new Field(value, "1"));
        }
        return position + 1 === count ? value : tree.expressions.add(new Field(value, "0"));
    }
    const method = "tsonic_runtime::Context::from_executor";
    const values = tree.expressions.run(inputs);
    return tree.expressions.add(new Builtin(method, values, false));
}

// A composed operand can transport the whole requirement as its only
// component. A concrete operand in a mixed caller needs no executor.
function suppliedContext(supplier: Supplier): RequirementId | null {
    if (is<FromCaller>(supplier)) {
        return supplier.requirement;
    }
    if (is<Built>(supplier) && rowCount(supplier.parts) === 1) {
        const part: borrow<Supplier> = rowAt(supplier.parts, 0);
        if (is<FromCaller>(part)) {
            return part.requirement;
        }
    }
    return null;
}

export function contextArgument(
    tree: mut<Tree>,
    page: Source,
    target: InstanceId,
    driver: boolean,
    supplies: List<Supplier> | null,
): Id<Expression> | null {
    const families: borrow<Families> = page.layout.families;
    const group = families.groups().instance(target);
    if (!families.disposals.conditional(group)) {
        return null;
    }
    const definition = families.written.at(group);
    let parts = new IdList<Expression>();
    for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
        if (component(new Forms(page.program, page.layout), group, i)) {
            if (supplies === null) {
                parts.append(contextInput(tree, page, null, driver));
            } else {
                const size = definition.requirements.count();
                if (rowCount(supplies) < size) {
                    throw new Error("Missing suppliers at a disposal call");
                }
                const supplier: borrow<Supplier> = rowAt(supplies, rowCount(supplies) - size + i);
                const key = suppliedContext(supplier);
                parts.append(contextInput(tree, page, key, key !== null));
            }
        }
    }
    if (parts.count() === 0) {
        return null;
    }
    let remaining = parts.count() - 1;
    let result = parts.at(remaining);
    while (remaining !== 0) {
        remaining -= 1;
        let pair = new IdList<Expression>();
        pair.append(parts.at(remaining));
        pair.append(result);
        const elements = tree.expressions.run(pair);
        result = tree.expressions.add(new Tuple(elements));
    }
    return result;
}

export function memberContext(tree: mut<Tree>, page: Source, index: uint32): Id<Expression> {
    const requirement = page.layout.families.requirements.direct(new Id<Need>(index));
    const id = page.body.id;
    const families: borrow<Families> = page.layout.families;
    const driver = is<Id<InstanceKey>>(id)
        ? families.disposals.driven(families.groups().instance(id))
        : rowCount(page.body.signature.implicit) !== 0;
    return contextInput(tree, page, requirement, driver);
}

export function disposeValue(tree: mut<Tree>, page: Source, index: uint32, value: Id<Expression>): Id<Expression> {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    const requirement = page.layout.families.requirements.direct(new Id<Need>(index));
    inputs.append(contextInput(tree, page, requirement, true));
    let operation = new Builtin("dispose", tree.expressions.run(inputs), false);
    const path = disposalName(new Forms(page.program, page.layout), index);
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    let args = new IdList<Type>();
    args.append(tree.types.add(new Type("_", null, null, null)));
    trait.actuals = tree.types.run(args);
    operation.qualification = trait;
    return tree.expressions.add(operation);
}

export function evaluationTraits(tree: mut<Tree>, forms: Forms): boolean {
    if (!disposalTraits(tree, forms)) {
        return false;
    }
    const identity = forms.layout.structs.typeKey;
    if (identity !== "" && !identities(tree, forms, identity)) {
        return false;
    }
    for (let i: uint32 = 0; i < forms.layout.families.requirements.evaluations.count(); i += 1) {
        const name = rowAt(forms.layout.structs.evaluations, i);
        const entry = forms.layout.families.requirements.evaluations.entry(i);
        if (!implementations(tree, forms, entry, name)) {
            return false;
        }
    }
    return true;
}

function qualification(tree: mut<Tree>, page: Source, index: uint32, args: IdList<Type>): Type {
    const path = concat("crate::tsonic_types::", rowAt(page.layout.structs.evaluations, index));
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    if (args.count() !== 0) {
        trait.actuals = tree.types.run(args);
    }
    return trait;
}

function keyTrait(tree: mut<Tree>, page: Source, value: Type): Type {
    const path = concat("crate::tsonic_types::", page.layout.structs.typeKey);
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    let args = new IdList<Type>();
    args.append(tree.types.add(value));
    trait.actuals = tree.types.run(args);
    return trait;
}

function appliedOperand(page: Forms, index: uint32, term: Term): Term {
    if (term.slot !== null || term.count === 0 || !page.program.types.open(term.type)) {
        return term;
    }
    const head = page.layout.families.operandHead(index);
    if (head === null) {
        return term;
    }
    return new Term(null, head, term.first, term.count, term.varies);
}

function keyValue(tree: mut<Tree>, page: Source, subject: TypeId): Id<Expression> {
    const body = page.body.id;
    const root = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
    const families: borrow<Families> = page.layout.families;
    const group = families.groups().instance(root);
    const definition = families.written.at(group);
    for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
        const item = families.requirements.at(definition.requirements.at(i));
        const fact: borrow<Fact> = families.requirements.need(item.need).fact;
        if (
            !is<LiteralNeed>(fact) ||
            !fact.identity ||
            !families.requirements.terms().term(item.subject).same(subject)
        ) {
            continue;
        }
        const index = families.bounds.operands.lookup(group.position, i);
        if (index !== null) {
            const term = rowAt(families.bounds.arguments, index);
            const argument = predicateArgument(
                tree,
                new Forms(page.program, page.layout),
                appliedOperand(new Forms(page.program, page.layout), item.need.position, term),
            );
            let read = new Global("VALUE", false);
            read.qualification = keyTrait(tree, page, argument);
            return tree.expressions.add(read);
        }
    }
    throw new Error("Missing argument of a declared type identity");
}

function operandBounds(tree: mut<Tree>, page: Source, group: InstanceId, rows: mut<IdList<Type>>): void {
    const families: borrow<Families> = page.layout.families;
    const definition = families.written.at(group);
    const forms = new Forms(page.program, page.layout);
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
        const index = families.bounds.operands.lookup(group.position, i);
        if (index === null) {
            continue;
        }
        const term = rowAt(families.bounds.arguments, index);
        if (!term.varies) {
            continue;
        }
        const item = families.requirements.at(definition.requirements.at(i));
        const fact: borrow<Fact> = families.requirements.need(item.need).fact;
        let head = unit();
        let bounds = new IdList<Type>();
        if (is<LiteralNeed>(fact) && fact.identity) {
            if (term.slot !== null && seen.insert(term.slot, 0, 1) !== null) {
                continue;
            }
            const value = predicateArgument(tree, forms, appliedOperand(forms, item.need.position, term));
            const key = keyTrait(tree, page, value);
            bounds.append(tree.types.add(key));
        } else if (is<Choice>(fact) && fact.disposal && families.disposals.transfers(item.need.position)) {
            const trait = disposalTrait(tree, forms, item.need.position, term);
            bounds.append(tree.types.add(trait));
        } else if (is<End>(fact)) {
            const fixed = families.operandHead(item.need.position);
            if (fixed === null) {
                continue;
            }
            const name = operationBound(page.layout, families.recordOperation(item.need));
            if (name === null) {
                continue;
            }
            // The recursive worklist gives the Rust record its concrete name.
            // Its arguments still refer to the binders of the current function.
            const record = new Term(null, fixed, term.first, term.count, term.varies);
            head = predicateArgument(tree, forms, record);
            bounds.append(tree.types.add(new Type(name, null, null, null)));
        } else {
            continue;
        }
        head.bounds = tree.types.run(bounds);
        rows.append(tree.types.add(head));
    }
}

export function evaluationBounds(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    const families: borrow<Families> = page.layout.families;
    operandBounds(tree, page, families.groups().instance(id), rows);
    const own = families.written.at(id).own;
    if (own === null || families.requirements.evaluationCount(own) === 0) {
        return;
    }
    const forms = new Forms(page.program, page.layout);
    const group = families.groups().instance(id);
    for (let i: uint32 = 0; i < families.requirements.evaluationCount(own); i += 1) {
        const tuple = families.requirements.evaluationAt(own, i);
        const first = families.bounds.evaluations.lookup(group.position, i);
        if (first === null) {
            throw new Error("Missing projected evaluation tuple");
        }
        let args = new IdList<Type>();
        for (let j: uint32 = 0; j < rowCount(tuple.arguments); j += 1) {
            const term = rowAt(families.bounds.arguments, first + j);
            const actual = predicateArgument(tree, forms, term);
            args.append(tree.types.add(actual));
        }
        const trait = qualification(tree, page, tuple.site, args);
        let subject = unit();
        let bounds = new IdList<Type>();
        bounds.append(tree.types.add(trait));
        subject.bounds = tree.types.run(bounds);
        rows.append(tree.types.add(subject));
    }
}

function evaluated(tree: mut<Tree>, page: Source, value: Computed): Id<Expression> {
    const body = page.body.id;
    const root = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
    let read = new Global("VALUE", false);
    const index = page.layout.families.requirements.evaluations.position(value);
    const evaluation = page.layout.families.requirements.evaluations.entry(index);
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < evaluation.parameters.count(); i += 1) {
        const slot = page.layout.families.binder(page.program, root, evaluation.parameters.at(i));
        if (slot === null) {
            throw new Error("Missing binder of an evaluated operand");
        }
        args.append(tree.types.add(parameter(slot)));
    }
    read.qualification = qualification(tree, page, index, args);
    return tree.expressions.add(read);
}

export function constantInput(tree: mut<Tree>, page: Source, id: ConstantId | SymbolicLiteral): Id<Expression> | null {
    if (!is<SymbolicLiteral>(id)) {
        return constant(tree, new Forms(page.program, page.layout), id);
    }
    const value = id.value;
    if (is<TypeKeyConstant>(value)) {
        return keyValue(tree, page, value.subject);
    }
    if (is<Computed>(value)) {
        return evaluated(tree, page, value);
    }
    if (is<OpenNumber>(value)) {
        return writtenNumber(tree, value, scalarName(page, value.type));
    }
    if (is<StaticConstant>(value)) {
        const body = page.body.id;
        const root = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
        const slot = page.layout.families.binder(page.program, root, value.term);
        if (slot !== null) {
            const name = parameter(slot).name;
            const read = tree.expressions.add(new Global(name, false));
            return page.program.types.kind(value.type).same(kindUInt32) ? lengthValue(tree, read) : read;
        }
    }
    return null;
}
