import type { Selection } from "@program/targets/publication/select";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { BindingRef } from "@core/bodies/structure";
import { Host } from "@program/targets/control/bodies";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { optionalPayload } from "@program/types/type-contents";
import { routineSubject } from "@program/targets/parameters/subject";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Joins } from "../../layout/joins.js";
import { absence, nullable, tagged } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import {
    Address,
    Binary,
    Builtin,
    Global,
    Load,
    Method,
    Optional,
    Truth,
    type Expression,
} from "../../tree/expression.js";
import { Trait, type TraitMethod, Variant } from "../../tree/item.js";
import { rustOr } from "../../tree/operator.js";
import { Hold } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { armPath, type ArmSource } from "../values/arm.js";
import { parameter } from "./generic.js";
import { Forms, choiceType, valueType } from "./typing.js";

function unit(): Type {
    return new Type("()", null, null, null);
}

function arms(forms: Forms, type: TypeId): IdList<TypeRow> {
    let items = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < forms.program.types.memberCount(type); i += 1) {
        const item = forms.program.types.member(type, i);
        if (!absence(forms.program, item)) {
            items.append(item);
        }
    }
    return move(items);
}

function required(tree: mut<Tree>, forms: Forms, row: uint32): Type {
    const joins: borrow<Joins> = forms.layout.families.joins;
    const owner = joins.owners.at(row);
    const members = arms(forms, joins.patterns.at(row));
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < members.count(); i += 1) {
        const arm = members.at(i);
        const slot = forms.layout.families.binder(forms.program, owner, arm);
        const ty = slot === null ? valueType(tree, forms, arm) : parameter(slot);
        if (ty === null) {
            throw new Error("Missing type of a joined arm");
        }
        args.append(tree.types.add(ty));
    }
    const name = concat("crate::tsonic_types::", rowAt(forms.layout.structs.joins, row));
    tree.usage.name(name);
    let result = new Type(name, null, null, null);
    result.actuals = tree.types.run(args);
    return result;
}

export function joinedType(tree: mut<Tree>, forms: Forms, id: InstanceId, pattern: TypeId): Type | null {
    const index = forms.layout.families.joins.lookup(forms.program, id, pattern);
    if (index === null) {
        return null;
    }
    const contract = required(tree, forms, index);
    const payload = new Type("associated-payload", tree.types.add(contract), null, null);
    return nullable(forms.program, pattern) ? new Type("Option", tree.types.add(payload), null, null) : payload;
}

export function joinBounds(tree: mut<Tree>, forms: Forms, id: InstanceId, rows: mut<IdList<Type>>): void {
    for (let i: uint32 = 0; i < forms.layout.families.joins.owners.count(); i += 1) {
        if (forms.layout.families.joins.owners.at(i).same(id)) {
            let subject = unit();
            const contract = required(tree, forms, i);
            let bounds = new IdList<Type>();
            bounds.append(tree.types.add(contract));
            subject.bounds = tree.types.run(bounds);
            rows.append(tree.types.add(subject));
        }
    }
}

function selectedUnion(forms: Forms, id: InstanceId, pattern: TypeId): TypeId | null {
    const written = forms.layout.families.written.body(id);
    const selection: borrow<Selection> = forms.layout.selection;
    const closed = selection.body(selection.facts.bodies.instance(id), new Host());
    if (written.signature.result.type.same(pattern)) {
        return closed.signature.result.type;
    }
    for (let i: uint32 = 0; i < rowCount(written.bindings); i += 1) {
        if (rowAt(written.bindings, i).type.same(pattern)) {
            const local = forms.layout.families.written.binding(id, new BindingRef(written.owner, i));
            if (local !== null) {
                return closed.binding(local).type;
            }
        }
    }
    return null;
}

function declare(tree: mut<Tree>, forms: Forms, row: uint32): void {
    const name = rowAt(forms.layout.structs.joins, row);
    const pattern = forms.layout.families.joins.patterns.at(row);
    const owner = forms.layout.families.joins.owners.at(row);
    const members = arms(forms, pattern);
    let methods = new IdList<TraitMethod>();
    const run = tree.methods.run(methods);
    let declaration = new Trait(name, null, run, null);
    let params = new IdList<Type>();
    let variants = new IdList<Variant>();
    for (let i: uint32 = 0; i < members.count(); i += 1) {
        const ty = parameter(i);
        params.append(tree.types.add(ty));
        variants.append(tree.variants.add(new Variant("", ty, false, false, false)));
    }
    declaration.parameters = tree.types.run(params);
    declaration.joined = tree.variants.run(variants);
    tree.items.add(declaration);
    const applications = forms.layout.families.groups().members(owner);
    let prefixes = new PairIndex();
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(applications); i += 1) {
        const id = rowAt(applications, i);
        if (!is<Id<InstanceKey>>(id)) {
            throw new Error("Expected a routine for a projected union");
        }
        const subject = routineSubject(forms.program, forms.layout.selection, id);
        let tuple: uint32 = 0;
        let actuals = new IdList<TypeRow>();
        for (let j: uint32 = 0; j < members.count(); j += 1) {
            const arm = members.at(j);
            const slot = subject.position(forms.program, arm);
            const type = slot === null ? arm : subject.actual(forms.program, slot);
            actuals.append(type);
            const fresh = prefixes.count() + 1;
            tuple = prefixes.insert(tuple, type.position, fresh) ?? fresh;
        }
        const type = selectedUnion(forms, id, pattern);
        if (type === null || seen.insert(tuple, 0, 1) !== null) {
            continue;
        }
        const enumeration = tagged(forms.program, type);
        const output = enumeration ? choiceType(tree, forms, type, false) : valueType(tree, forms, actuals.at(0));
        if (output === null) {
            throw new Error("No representation of a joined union");
        }
        let args = new IdList<Type>();
        let tags = new IdList<Variant>();
        for (let j: uint32 = 0; j < members.count(); j += 1) {
            const arm = actuals.at(j);
            const ty = valueType(tree, forms, arm);
            if (ty === null) {
                throw new Error("Missing type of a supplied union arm");
            }
            const path = enumeration ? armPath(tree, forms, type, arm, false) : "";
            tags.append(tree.variants.add(new Variant(path, ty, false, false, forms.layout.boxes.has(arm))));
            args.append(tree.types.add(ty));
        }
        let implementation = new Trait(name, unit(), run, null);
        implementation.parameters = tree.types.run(args);
        implementation.image = output;
        implementation.joined = tree.variants.run(tags);
        tree.items.add(implementation);
    }
}

export function joinTraits(tree: mut<Tree>, forms: Forms): void {
    for (let i: uint32 = 0; i < forms.layout.families.joins.patterns.count(); i += 1) {
        declare(tree, forms, i);
    }
}

function indexOf(page: Source, type: TypeId): uint32 | null {
    const id = page.body.id;
    return is<Id<InstanceKey>>(id) ? page.layout.families.joins.lookup(page.program, id, type) : null;
}

function operation(frame: mut<Frame>, page: Source, row: uint32, name: string): ExpressionId {
    let path = new Global(name, false);
    path.qualification = required(frame.tree, new Forms(page.program, page.layout), row);
    frame.tree.usage.name(
        concat(concat("crate::tsonic_types::", rowAt(page.layout.structs.joins, row)), concat("::", name)),
    );
    return frame.expression(path);
}

export function joinedArm(
    frame: mut<Frame>,
    page: Source,
    target: TypeId,
    source: TypeId,
    value: ExpressionId,
): ExpressionId | null {
    const index = indexOf(page, target);
    if (index === null) {
        return null;
    }
    const from = optionalPayload(page.program, source) ?? source;
    const forms = new Forms(page.program, page.layout);
    const members = arms(forms, target);
    for (let i: uint32 = 0; i < members.count(); i += 1) {
        if (!from.same(members.at(i))) {
            continue;
        }
        const method = concat("inject_", decimal(i));
        let inputs = new IdList<Expression>();
        inputs.append(value);
        if (!source.same(from)) {
            inputs.append(operation(frame, page, index, method));
            const argumentsRun = frame.tree.expressions.run(inputs);
            return frame.expression(new Builtin("Option::map", argumentsRun, false));
        }
        const qualification = required(frame.tree, forms, index);
        frame.tree.usage.name(concat(qualification.name, concat("::", method)));
        let call = new Builtin(method, frame.tree.expressions.run(inputs), false);
        call.qualification = qualification;
        const result = frame.expression(call);
        return nullable(page.program, target) ? frame.expression(new Optional(result)) : result;
    }
    return null;
}

export function joinedTest(
    frame: mut<Frame>,
    page: Source,
    type: TypeId,
    value: ExpressionId,
    tested: IdList<TypeRow>,
): ExpressionId | null {
    const index = indexOf(page, type);
    if (index === null) {
        return null;
    }
    const members = arms(new Forms(page.program, page.layout), type);
    const option = nullable(page.program, type);
    let reference = frame.expression(new Address(value, false, true));
    if (tested.count() > 1) {
        const home = frame.fresh();
        frame.statement(new Hold(home, reference));
        reference = frame.tree.read(home);
    }
    let result: ExpressionId | null = null;
    for (let i: uint32 = 0; i < tested.count(); i += 1) {
        const arm = tested.at(i);
        let test: ExpressionId | null = null;
        if (absence(page.program, arm)) {
            test = frame.expression(new Method(reference, "is_none"));
        }
        for (let j: uint32 = 0; j < members.count(); j += 1) {
            if (!arm.same(members.at(j))) {
                continue;
            }
            const name = concat("has_", decimal(j));
            let inputs = new IdList<Expression>();
            if (option) {
                inputs.append(frame.expression(new Method(reference, "as_ref")));
                inputs.append(operation(frame, page, index, name));
                const run = frame.tree.expressions.run(inputs);
                test = frame.expression(new Builtin("Option::is_some_and", run, false));
            } else {
                const qualification = required(frame.tree, new Forms(page.program, page.layout), index);
                frame.tree.usage.name(concat(qualification.name, concat("::", name)));
                inputs.append(reference);
                let call = new Builtin(name, frame.tree.expressions.run(inputs), false);
                call.qualification = qualification;
                test = frame.expression(call);
            }
        }
        if (test !== null) {
            result = result === null ? test : frame.expression(new Binary(result, rustOr, test));
        }
    }
    return result ?? frame.expression(new Truth(false));
}

export function joinedRead(
    frame: mut<Frame>,
    page: Source,
    owner: ArmSource,
    arm: TypeId,
    consume: boolean,
): ExpressionId | null {
    const index = indexOf(page, owner.type);
    if (index === null || absence(page.program, arm)) {
        return null;
    }
    const forms = new Forms(page.program, page.layout);
    const members = arms(forms, owner.type);
    for (let i: uint32 = 0; i < members.count(); i += 1) {
        if (!members.at(i).same(arm)) {
            continue;
        }
        const name = concat(consume ? "take_" : owner.write ? "edit_" : "read_", decimal(i));
        const qualification = required(frame.tree, forms, index);
        frame.tree.usage.name(concat(qualification.name, concat("::", name)));
        let value = owner.value;
        if (nullable(page.program, owner.type)) {
            if (!consume) {
                value = frame.expression(new Method(value, owner.write ? "as_mut" : "as_ref"));
            }
            value = frame.expression(new Method(value, "unwrap"));
        } else if (!consume) {
            value = frame.expression(new Address(value, owner.write, true));
        }
        let inputs = new IdList<Expression>();
        inputs.append(value);
        let call = new Builtin(name, frame.tree.expressions.run(inputs), false);
        call.qualification = qualification;
        const item = frame.expression(call);
        return consume ? item : frame.expression(new Load(item, true));
    }
    return null;
}
