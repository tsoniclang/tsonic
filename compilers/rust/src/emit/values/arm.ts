import { primaryWord } from "../frame/bindings.js";
import { armNames, valueRole } from "@program/targets/selection/suggestions";
import { localWord } from "../frame/bindings.js";
import { identifier, publicWord } from "../../selection/names.js";
import { optionalPayload } from "@program/types/type-contents";
import { fieldPath, storageWrapper } from "../../layout/packed.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { rowAt, rowCount } from "@platform/list";
import type { SharedField } from "@core/bodies/expressions";
import { type Forms, valueRow } from "../types/typing.js";
import type { ImplicitlyCopyable, borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type TypeId, readPassing } from "@types/rows/type-rows";
import { kindCallable, kindInterface } from "@types/domains/domains";
import { concat } from "../../platform/format.js";
import { absence, nullable, tagged } from "../../layout/union.js";
import {
    Builtin,
    Common,
    type Expression,
    Extract,
    Field,
    Load,
    Method,
    Optional,
    Payload,
    Projection,
    VariantPath,
} from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { ClassLayout } from "@core/storage/layout";
import type { PackedPlacement } from "@core/storage/packed";
import { is } from "@platform/core";

export function armWord(forms: Forms, union: TypeId, arm: TypeId): string {
    const names = armNames(forms.program, forms.layout.selection.facts.names, union, arm, null);
    return identifier(publicWord(localWord(names, 0) ?? primaryWord(valueRole.names(null))));
}

export function armPath(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, loan: boolean): string {
    const path = forms.layout.structs.unions.path(forms.program, union, loan);
    tree.usage.name(path);
    return concat(concat(path, "::"), forms.layout.structs.unions.variant(forms.program, union, arm));
}

export function pack(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, value: Id<Expression>): Id<Expression> {
    const program: borrow<Program> = forms.program;
    let inner = value;
    if (forms.layout.boxes.has(arm)) {
        let args = new IdList<Expression>();
        args.append(value);
        const inputs = tree.expressions.run(args);
        inner = tree.expressions.add(new Builtin("tsonic_runtime::Block::new", inputs, false));
    }
    if (!tagged(program, union)) {
        let whole = new Optional(inner);
        if (program.types.kind(arm).same(kindInterface) && is<Builtin>(tree.expressionAt(inner))) {
            whole.payload = valueRow(tree, forms, arm);
        }
        return tree.expressions.add(whole);
    }
    let values = new IdList<Expression>();
    values.append(inner);
    const args = tree.expressions.run(values);
    const constructor = armPath(tree, forms, union, arm, false);
    const payload = tree.expressions.add(new Builtin(constructor, args, false));
    if (!nullable(program, union)) {
        return payload;
    }
    return tree.expressions.add(new Optional(payload));
}

// The struct whose pattern can name this field. A wrapped packed field and a native struct have none.
export function patternPath(tree: mut<Tree>, forms: Forms, type: TypeId, position: uint32): string | null {
    const row: borrow<ClassLayout | null> = forms.program.classLayout(type);
    const plan: borrow<PackedPlacement | null> = forms.program.packed(type);
    if ((row !== null && row.form.external !== null) || (plan !== null && storageWrapper(plan, position) !== null)) {
        return null;
    }
    const path = forms.layout.structs.path(type);
    tree.usage.name(path);
    return path;
}

export function belowArm(tree: Tree, object: Id<Expression>): boolean {
    const row = tree.expressionAt(object);
    return (
        is<Payload | Common>(row) || (is<Extract>(row) && !row.consume) || (is<Field>(row) && row.structure !== null)
    );
}

export function common(tree: mut<Tree>, forms: Forms, owner: ArmSource, step: SharedField): Id<Expression> | null {
    const type = owner.type;
    if (rowCount(step.members) === 0) {
        return null;
    }
    if (!tagged(forms.program, type)) {
        if (rowCount(step.members) !== 1) {
            return null;
        }
        const field = rowAt(step.members, 0);
        const at = field.field;
        if (at === null) {
            return null;
        }
        const value = type.same(field.type) ? owner.value : selectArm(tree, forms, owner, field.type);
        if (value === null) {
            return null;
        }
        let place = new Field(value, fieldPath(forms.program, forms.layout.fields, field.type, at));
        place.structure = belowArm(tree, value) ? patternPath(tree, forms, field.type, at) : null;
        return tree.expressions.add(place);
    }
    const optional = nullable(forms.program, type);
    let fields = new IdList<Projection>();
    for (let i: uint32 = 0; i < rowCount(step.members); i += 1) {
        const field = rowAt(step.members, i);
        const at = field.field;
        if (at === null) {
            continue;
        }
        if (forms.program.fieldsOf(field.type) === null) {
            return null;
        }
        const tag = new VariantPath(
            armPath(tree, forms, type, field.type, owner.loan),
            optional,
            armWord(forms, type, field.type),
        );
        const structure = owner.loan ? null : patternPath(tree, forms, field.type, at);
        fields.append(
            tree.projections.add(
                new Projection(
                    tag,
                    forms.layout.boxes.has(field.type),
                    fieldPath(forms.program, forms.layout.fields, field.type, at),
                    structure,
                ),
            ),
        );
    }
    const run = tree.projections.run(fields);
    return tree.expressions.add(
        new Common(owner.value, run, owner.write, run.count === forms.program.types.memberCount(type)),
    );
}

export class ArmSource implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: Id<Expression>;
    readonly loan: boolean;
    readonly write: boolean;
    constructor(type: TypeId, value: Id<Expression>, loan: boolean, write: boolean) {
        this.write = write;
        this.type = type;
        this.value = value;
        this.loan = loan;
    }
}

export function selectArm(tree: mut<Tree>, forms: Forms, owner: ArmSource, arm: TypeId): Id<Expression> | null {
    const write = owner.write;
    // The verifier has selected absence. There is no payload to address.
    if (absence(forms.program, arm)) {
        return write ? null : tree.expressions.add(new Optional(null));
    }
    const only = optionalPayload(forms.program, owner.type);
    if (only !== null && !only.same(arm)) {
        return null;
    }
    if (owner.loan) {
        // Calling a retained function mutates its environment, never the
        // handle in the borrowed union. Keep its existing pointer.
        if (write && !forms.program.types.kind(arm).same(kindCallable)) {
            return null;
        }
        let item: Id<Expression>;
        if (only !== null) {
            item = tree.expressions.add(new Method(owner.value, "unwrap"));
        } else {
            const tag = new VariantPath(
                armPath(tree, forms, owner.type, arm, true),
                nullable(forms.program, owner.type),
                armWord(forms, owner.type, arm),
            );
            item = tree.expressions.add(new Extract(owner.value, tag, false, true, false));
        }
        if (!forms.layout.pointer(arm, readPassing)) {
            return item;
        }
        return tree.expressions.add(new Load(item, false));
    }
    const boxed = forms.layout.boxes.has(arm);
    if (only !== null) {
        return tree.expressions.add(new Payload(owner.value, write, boxed, armWord(forms, owner.type, arm)));
    }
    const tag = new VariantPath(
        armPath(tree, forms, owner.type, arm, false),
        nullable(forms.program, owner.type),
        armWord(forms, owner.type, arm),
    );
    return tree.expressions.add(new Extract(owner.value, tag, write, false, boxed));
}
