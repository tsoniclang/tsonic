import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { Constant } from "@core/storage/constant";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { PublishedExpression } from "@program/targets/control/bodies";
import { Computed, SymbolicLiteral } from "@program/targets/control/events";
import type { Evaluation } from "@program/targets/needs/evaluations";
import { concat } from "../../platform/format.js";
import { Global, type Expression } from "../../tree/expression.js";
import { Trait, type TraitMethod } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import type { Source } from "../frame/source.js";
import { constant } from "../values/constant.js";
import { constDomain, parameter } from "./generic.js";
import { type Forms, nativeArgument, valueType } from "./typing.js";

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

export function evaluationTraits(tree: mut<Tree>, forms: Forms): boolean {
    for (let i: uint32 = 0; i < forms.layout.families.requirements.evaluations.count(); i += 1) {
        const name = rowAt(forms.layout.structs.evaluations, i);
        const entry = forms.layout.families.requirements.evaluations.entry(i);
        if (!implementations(tree, forms, entry, name)) {
            return false;
        }
    }
    return true;
}

function qualification(tree: mut<Tree>, page: Source, id: InstanceId, value: Computed): Type {
    const index = page.layout.families.requirements.evaluations.position(value);
    const evaluation = page.layout.families.requirements.evaluations.entry(index);
    const path = concat("crate::tsonic_types::", rowAt(page.layout.structs.evaluations, index));
    tree.usage.name(path);
    let trait = new Type(path, null, null, null);
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < evaluation.parameters.count(); i += 1) {
        const slot = page.layout.families.binder(page.program, id, evaluation.parameters.at(i));
        if (slot === null) {
            throw new Error("Missing binder of an evaluated operand");
        }
        args.append(tree.types.add(parameter(slot)));
    }
    if (args.count() !== 0) {
        trait.actuals = tree.types.run(args);
    }
    return trait;
}

export function evaluationBounds(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    if (page.layout.families.requirements.evaluations.count() === 0) {
        return;
    }
    for (let i: uint32 = 0; i < page.body.expressionCount(); i += 1) {
        const kind: borrow<PublishedExpression> = page.body.expression(page.body.expressionRef(i)).kind;
        if (!is<SymbolicLiteral>(kind)) {
            continue;
        }
        const value = kind.value;
        if (is<Computed>(value)) {
            const trait = qualification(tree, page, id, value);
            if (trait.actuals !== null) {
                let subject = unit();
                let bounds = new IdList<Type>();
                bounds.append(tree.types.add(trait));
                subject.bounds = tree.types.run(bounds);
                rows.append(tree.types.add(subject));
            }
        }
    }
}

export function evaluated(tree: mut<Tree>, page: Source, value: Computed): Id<Expression> {
    const body = page.body.id;
    const root = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
    let read = new Global("VALUE", false);
    read.qualification = qualification(tree, page, root, value);
    return tree.expressions.add(read);
}
