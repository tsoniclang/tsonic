import { optionalPayload } from "@program/types/type-contents";
import { fieldPath } from "../../layout/packed.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { SharedStep } from "@core/storage/place";
import type { Forms } from "../types/typing.js";
import type { ImplicitlyCopyable, borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindCallable } from "@types/domains/domains";
import { concat } from "../../platform/format.js";
import { absence, loanPath, partName, unionPath, nullable, tagged } from "../../layout/union.js";
import { readPassing } from "@types/rows/type-rows";
import { pointer } from "../../layout/loan.js";
import {
    Common,
    Field,
    Extract,
    Method,
    Load,
    Payload,
    Projection,
    VariantPath,
    Builtin,
    type Expression,
    Optional,
} from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export function armPath(tree: mut<Tree>, forms: Forms, union: TypeId, arm: TypeId, loan: boolean): string {
    const path = loan ? loanPath(union) : unionPath(union);
    tree.usage.name(path);
    return concat(concat(path, "::"), partName(forms.program, forms.layout.selection.names, arm));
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
        return tree.expressions.add(new Optional(inner));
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

export function common(
    tree: mut<Tree>,
    forms: Forms,
    code: Verified,
    owner: ArmSource,
    step: SharedStep,
): Id<Expression> | null {
    const type = owner.type;
    if (step.fields.count === 0) {
        return null;
    }
    if (!tagged(forms.program, type)) {
        if (step.fields.count !== 1) {
            return null;
        }
        const field = code.body.member(code.body.at(step.fields, 0));
        const at = field.position;
        if (at === null) {
            return null;
        }
        const value = selectArm(tree, forms, owner, field.member);
        if (value === null) {
            return null;
        }
        return tree.expressions.add(new Field(value, fieldPath(forms.program, forms.layout.fields, field.member, at)));
    }
    const optional = nullable(forms.program, type);
    let fields = new IdList<Projection>();
    for (let i: uint32 = 0; i < step.fields.count; i += 1) {
        const field = code.body.member(code.body.at(step.fields, i));
        const at = field.position;
        if (at === null || forms.program.fieldsOf(field.member) === null) {
            return null;
        }
        const tag = new VariantPath(armPath(tree, forms, type, field.member, owner.loan), optional);
        fields.append(
            tree.projections.add(
                new Projection(
                    tag,
                    forms.layout.boxes.has(field.member),
                    fieldPath(forms.program, forms.layout.fields, field.member, at),
                ),
            ),
        );
    }
    const run = tree.projections.run(fields);
    return tree.expressions.add(
        new Common(owner.value, run, owner.write, step.fields.count === forms.program.types.memberCount(type)),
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
            );
            item = tree.expressions.add(new Extract(owner.value, tag, false, true, false));
        }
        if (!pointer(forms.program, arm, readPassing, forms.layout)) {
            return item;
        }
        const address = tree.expressions.add(new Method(item, "as_ptr"));
        return tree.expressions.add(new Load(address, false));
    }
    const boxed = forms.layout.boxes.has(arm);
    if (only !== null) {
        return tree.expressions.add(new Payload(owner.value, write, boxed));
    }
    const tag = new VariantPath(armPath(tree, forms, owner.type, arm, false), nullable(forms.program, owner.type));
    return tree.expressions.add(new Extract(owner.value, tag, write, false, boxed));
}
