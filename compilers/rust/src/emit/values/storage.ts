import {
    DirectField,
    type FieldStorage,
    SignedSize,
    UnsignedSize,
    RawConstant,
    RawResult,
    RawStore,
    RawStoreConst,
} from "../../tree/choices.js";
import { rowCount } from "@platform/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { TypeId } from "@types/rows/type-rows";
import { IdList } from "@base/identity/list";
import { nativeField } from "../../layout/class.js";
import { fieldPath } from "../../layout/packed.js";
import { Adapt, Builtin, Cast, type Expression, Field, Optional } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { type Forms, borrowedScalar, borrowedRecordField } from "../types/typing.js";
import { belowArm, patternPath } from "./arm.js";

// The place of one field. A native field keeps the form of its storage.
export function fieldPlace(
    tree: mut<Tree>,
    forms: Forms,
    object: Id<Expression>,
    type: TypeId,
    position: uint32,
): Id<Expression> {
    let field = new Field(object, fieldPath(forms.program, forms.layout.fields, type, position));
    if (belowArm(tree, object)) {
        field.structure = patternPath(tree, forms, type, position);
    }
    if (rowCount(forms.layout.fields.native) !== 0) {
        const native = nativeField(forms.program, forms.layout.fields, type, position);
        if (native !== null) {
            const form = native.storage;
            if (form === null) {
                throw new Error("Unvalidated native field storage");
            }
            field.storage = form;
        }
    }
    const place = tree.expressions.add(field);
    if (borrowedRecordField(forms, type, position)) {
        tree.referenceResult(place);
        if (borrowedScalar(forms, type, position)) {
            return tree.loanPlace(place);
        }
    }
    return place;
}

function storageForm(tree: Tree, place: Id<Expression>): FieldStorage {
    const row = tree.expressionAt(place);
    return is<Field>(row) ? row.storage : new DirectField();
}

export function converts(tree: Tree, place: Id<Expression>): boolean {
    return !is<DirectField>(storageForm(tree, place));
}

// The value of the source type that the place holds.
export function readStored(tree: mut<Tree>, place: Id<Expression>): Id<Expression> {
    const form = storageForm(tree, place);
    if (is<DirectField>(form)) {
        return place;
    }
    if (is<UnsignedSize | SignedSize>(form)) {
        return tree.expressions.add(new Cast(place, is<UnsignedSize>(form) ? "u64" : "i64"));
    }
    return tree.expressions.add(new Adapt(place, is<RawResult>(form) ? new RawResult() : new RawConstant()));
}

// The finished value in the form that the place stores.
export function writeStored(tree: mut<Tree>, place: Id<Expression>, value: Id<Expression>): Id<Expression> {
    const form = storageForm(tree, place);
    if (is<DirectField>(form)) {
        return value;
    }
    if (is<UnsignedSize | SignedSize>(form)) {
        return tree.expressions.add(new Cast(value, is<UnsignedSize>(form) ? "usize" : "isize"));
    }
    const mutable = is<RawResult>(form);
    const row = tree.expressionAt(value);
    if (is<Optional>(row) && row.value === null) {
        let none = new IdList<Expression>();
        const inputs = tree.expressions.run(none);
        return tree.expressions.add(new Builtin(mutable ? "core::ptr::null_mut" : "core::ptr::null", inputs, false));
    }
    return tree.expressions.add(new Adapt(value, mutable ? new RawStore() : new RawStoreConst()));
}
