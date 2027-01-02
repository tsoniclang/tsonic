import { placeReference } from "../expressions/places.js";
import type { Requirements } from "@program/targets/needs/carry";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { ExpressionRef, Point } from "@core/bodies/structure";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { TestAnswer, Supplied } from "@program/targets/needs/answers";
import type { NeedId } from "@program/targets/needs/need";
import { type TypeId, type TypeRow, readPassing } from "@types/rows/type-rows";
import { fieldPath } from "../../layout/packed.js";
import { question } from "../../layout/questions.js";
import { optionalPayload } from "@program/types/type-contents";
import { nullable, tagged } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import { Builtin, type Expression, Method, Projection, VariantPath } from "../../tree/expression.js";
import { Question, Trait, type TraitMethod } from "../../tree/item.js";
import type { Run } from "../../tree/run.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { armPath } from "../values/arm.js";
import { parameter, Forms, contentType, valueType } from "./typing.js";

function unit(): Type {
    return new Type("()", null, null, null);
}

function column(forms: Forms, type: TypeId, name: string): string {
    const fields = forms.program.fieldsOf(type);
    for (let i: uint32 = 0; fields !== null && i < fields.count; i += 1) {
        if (forms.program.field(forms.program.at(fields, i)).name === name) {
            return fieldPath(forms.program, forms.layout.fields, type, i);
        }
    }
    throw new Error("Missing field in a checked structural projection");
}

function checked(tree: mut<Tree>, forms: Forms, record: TypeId, fields: Run<Type>, supplied: Supplied): Question {
    const type = supplied.term;
    const answer: borrow<TestAnswer | null> = supplied.test;
    if (answer === null) {
        throw new Error("Missing structural answer");
    }
    let positive = new IdList<TypeRow>();
    const constant = answer.constant;
    if (constant !== null && constant) {
        for (let i: uint32 = 0; i < forms.program.types.memberCount(type); i += 1) {
            positive.append(forms.program.types.member(type, i));
        }
    } else if (constant === null) {
        for (let i: uint32 = 0; i < answer.yes.count(); i += 1) {
            positive.append(answer.yes.at(i));
        }
    }
    let paths = new IdList<VariantPath>();
    const option = nullable(forms.program, type);
    const enumeration = tagged(forms.program, type);
    for (let i: uint32 = 0; i < positive.count(); i += 1) {
        const arm = positive.at(i);
        const path = enumeration ? armPath(tree, forms, type, arm, false) : "";
        paths.append(tree.tags.add(new VariantPath(path, option, "")));
    }
    const arms = tree.tags.run(paths);
    let projections = new IdList<Projection>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const name = forms.program.types.fieldName(record, i);
        for (let j: uint32 = 0; j < positive.count(); j += 1) {
            const path = tree.tags.at(tree.tags.item(arms, j));
            const field = column(forms, positive.at(j), name);
            projections.append(tree.projections.add(new Projection(path, false, field, null)));
        }
    }
    const all = positive.count() === forms.program.types.memberCount(type);
    return new Question(fields, arms, tree.projections.run(projections), all);
}

function declare(tree: mut<Tree>, forms: Forms, name: string, record: TypeId): Run<Type> {
    let fields = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(record); i += 1) {
        const type = valueType(tree, forms, forms.program.types.argument(record, i));
        if (type === null) {
            throw new Error("Missing type of a structural field");
        }
        fields.append(tree.types.add(type));
    }
    const run = tree.types.run(fields);
    let parameters = new IdList<Type>();
    let input = parameter(0);
    input.requirement = "?Sized";
    parameters.append(tree.types.add(input));
    let methods = new IdList<TraitMethod>();
    let declaration = new Trait(name, null, tree.methods.run(methods), null);
    declaration.parameters = tree.types.run(parameters);
    let empty = new IdList<VariantPath>();
    let reads = new IdList<Projection>();
    declaration.question = new Question(run, tree.tags.run(empty), tree.projections.run(reads), false);
    tree.items.add(declaration);
    return run;
}

export function questionTraits(tree: mut<Tree>, forms: Forms): void {
    const declared = forms.layout.families.requirements.declared();
    const supplies = forms.layout.families.requirements.supplied();
    let seen = new PairIndex();
    let columns = new PairIndex();
    let runs = createList<Run<Type>>();
    for (let i: uint32 = 0; i < rowCount(supplies); i += 1) {
        const supplied = rowAt(supplies, i);
        const answer: borrow<TestAnswer | null> = supplied.test;
        if (answer === null) {
            continue;
        }
        const index = supplied.need.position;
        const name = rowAt(forms.layout.structs.questions, index);
        if (name === "" || seen.insert(index, supplied.term.position, 1) !== null) {
            continue;
        }
        const record = question(forms.program, declared, index);
        const need = declared.at(supplied.need);
        const receiver = forms.layout.families.requirements.functionBody(need.own);
        const group = receiver === null ? null : forms.layout.families.groups().instance(receiver);
        const slot = group === null ? null : forms.layout.families.binder(forms.program, group, need.subject);
        const read = group !== null && slot !== null && forms.layout.families.bounds.unsized(group, slot);
        const subject =
            read && optionalPayload(forms.program, supplied.term) !== null
                ? contentType(tree, forms, supplied.term, readPassing, false)
                : valueType(tree, forms, supplied.term);
        if (record === null || subject === null) {
            throw new Error("No representation for a supplied question");
        }
        const position = rowCount(runs);
        const start = columns.insert(index, 0, position);
        if (start === null) {
            appendRow(runs, declare(tree, forms, name, record));
        }
        const types = rowAt(runs, start ?? position);
        let methods = new IdList<TraitMethod>();
        let implementation = new Trait(name, unit(), tree.methods.run(methods), null);
        let args = new IdList<Type>();
        args.append(tree.types.add(subject));
        implementation.parameters = tree.types.run(args);
        implementation.question = checked(tree, forms, record, types, supplied);
        tree.items.add(implementation);
    }
}

function capability(tree: mut<Tree>, forms: Forms, id: InstanceId, need: NeedId, subject: TypeId): Type {
    const slot = forms.layout.families.binder(forms.program, id, subject);
    if (slot === null) {
        throw new Error("Unbound subject of a structural question");
    }
    const name = concat("crate::tsonic_types::", rowAt(forms.layout.structs.questions, need.position));
    tree.usage.name(name);
    let contract = new Type(name, null, null, null);
    let args = new IdList<Type>();
    args.append(tree.types.add(parameter(slot)));
    contract.actuals = tree.types.run(args);
    return contract;
}

export function questionBounds(tree: mut<Tree>, forms: Forms, id: InstanceId, rows: mut<IdList<Type>>): void {
    const definition = forms.layout.families.written.at(id);
    const table: borrow<Requirements> = forms.layout.families.requirements;
    for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
        const entry = table.at(definition.requirements.at(i));
        const need = entry.need;
        if (need.position >= table.declared().count() || rowAt(forms.layout.structs.questions, need.position) === "") {
            continue;
        }
        const term = table.terms().term(entry.subject);
        if (forms.layout.families.binder(forms.program, id, term) === null) {
            continue;
        }
        let subject = unit();
        let bounds = new IdList<Type>();
        const item = capability(tree, forms, id, need, term);
        bounds.append(tree.types.add(item));
        subject.bounds = tree.types.run(bounds);
        rows.append(tree.types.add(subject));
    }
}

function call(frame: mut<Frame>, page: Source, need: NeedId, name: string, value: ExpressionId): ExpressionId {
    const root = page.body.id;
    const id = is<Id<InstanceKey>>(root) ? root : page.program.closure(root).owner;
    const contract = capability(
        frame.tree,
        new Forms(page.program, page.layout),
        id,
        need,
        page.layout.families.requirements.need(need).subject,
    );
    frame.tree.usage.name(concat(contract.name, concat("::", name)));
    let inputs = new IdList<Expression>();
    inputs.append(placeReference(frame, value, false));
    let op = new Builtin(name, frame.tree.expressions.run(inputs), false);
    op.qualification = contract;
    return frame.expression(op);
}

export function structuralTest(
    frame: mut<Frame>,
    page: Source,
    at: ExpressionRef,
    value: ExpressionId,
): ExpressionId | null {
    const id = page.body.id;
    if (!is<Id<InstanceKey>>(id)) {
        return null;
    }
    const definition = page.layout.families.written.at(id);
    const own = definition.own;
    if (own === null) {
        return null;
    }
    const declared = page.layout.families.requirements.declared();
    const needs = declared.of(own);
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const key = needs.at(i);
        if (rowAt(page.layout.structs.questions, key.position) === "") {
            continue;
        }
        const need = declared.at(key);
        for (let j: uint32 = 0; j < rowCount(need.sites); j += 1) {
            const site = rowAt(need.sites, j);
            const point = site.at;
            if (
                site.path === definition.path &&
                is<Point>(point) &&
                is<ExpressionRef>(point.node) &&
                point.node.position === at.position
            ) {
                return call(frame, page, key, "accepts", value);
            }
        }
    }
    return null;
}

export function structuralField(
    frame: mut<Frame>,
    page: Source,
    type: TypeId,
    name: string,
    value: ExpressionId,
): ExpressionId | null {
    const id = page.body.id;
    if (!is<Id<InstanceKey>>(id)) {
        return null;
    }
    const own = page.layout.families.written.at(id).own;
    if (own === null) {
        return null;
    }
    const declared = page.layout.families.requirements.declared();
    const needs = declared.of(own);
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const key = needs.at(i);
        const record = question(page.program, declared, key.position);
        if (record === null || !declared.at(key).subject.same(type)) {
            continue;
        }
        for (let j: uint32 = 0; j < page.program.types.argumentCount(record); j += 1) {
            if (page.program.types.fieldName(record, j) === name) {
                const result = call(frame, page, key, concat("read_", decimal(j)), value);
                const present = frame.expression(new Method(result, "unwrap"));
                return frame.tree.loanPlace(present);
            }
        }
    }
    return null;
}
