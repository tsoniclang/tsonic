import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";
import { TakenNames } from "../../selection/taken.js";
import { Intrinsic, intrinsicAny, intrinsicChange } from "../../tree/intrinsic.js";
import type { Run } from "../../tree/run.js";
import { Associated, changeOrigin, type OriginName, originChange, Type } from "../../tree/type.js";
import type { Link } from "./link.js";

// Opaque protocols have a single origin. A user record instead names each loan.
export function protocolChanges(link: mut<Link>, present: boolean): Run<Type> | null {
    if (!present) {
        return null;
    }
    let row = new IdList<Type>();
    row.append(link.plain(originChange));
    return link.tree.types.run(row);
}

function named(link: Link, type: TypeId, index: uint32, used: mut<TakenNames>): OriginName {
    const source = link.names.families.changes.name(type, index);
    const preferred = link.names.spelling.value(source);
    return changeOrigin(used.free(0, preferred));
}

export function headerChanges(link: mut<Link>, type: TypeId): Run<Type> | null {
    const width = link.names.families.changes.count(type);
    if (width === 0) {
        return null;
    }
    let names = new TakenNames();
    let row = new IdList<Type>();
    for (let i: uint32 = 0; i < width; i += 1) {
        const origin = named(link, type, i, names);
        row.append(link.plain(origin));
    }
    return link.tree.types.run(row);
}

// Each field starts a separate projection. Its own pointer comes before the loans in its target.
// A nested struct lists its origins at the end, after the type arguments, in the native spelling.
class Projection {
    readonly owner: TypeId;
    readonly field: uint32 | null;
    position: uint32;
    whole: boolean;
    record: Id<Type> | null;
    private names: Run<Type> | null;

    constructor(owner: TypeId, field: uint32 | null, skip: boolean) {
        this.owner = owner;
        this.field = field;
        this.position = skip ? 1 : 0;
        this.whole = false;
        this.record = null;
        this.names = null;
    }

    next(this: mut<Projection>, link: mut<Link>): Id<Type> {
        const field = this.field;
        if (field === null && !this.whole) {
            return link.plain(intrinsicAny);
        }
        const index =
            field === null ? this.position : link.names.families.changes.inField(this.owner, field, this.position);
        this.position += 1;
        if (this.names === null) {
            this.names = headerChanges(link, this.owner);
        }
        const names = this.names;
        if (names === null || index >= names.count) {
            throw new Error("Missing declaration of a projected change origin");
        }
        const declared = link.tree.types.item(names, index);
        const record = this.record;
        if (record === null) {
            return declared;
        }
        const origin = link.tree.types.at(declared).name;
        if (!is<OriginName>(origin)) {
            throw new Error("Missing native name of a projected change origin");
        }
        return link.plain(new Associated(record, origin.name));
    }

    private marker(link: Link, type: Id<Type>): boolean {
        const name = link.tree.types.at(type).name;
        return (
            (is<OriginName>(name) && name.name === originChange.name) ||
            (is<Intrinsic>(name) && name.name === intrinsicChange.name)
        );
    }

    apply(this: mut<Projection>, link: mut<Link>, type: Id<Type>): Id<Type> {
        if (this.marker(link, type)) {
            return this.next(link);
        }
        const from = link.tree.types.at(type).inputs;
        if (from.count === 0) {
            return type;
        }
        const name = link.tree.types.at(type).name;
        let inputs = new IdList<Type>();
        for (let i: uint32 = 0; i < from.count; i += 1) {
            const before = link.tree.types.item(from, i);
            if (this.marker(link, before)) {
                inputs.append(this.next(link));
            } else {
                inputs.append(before);
            }
        }
        let changed = false;
        for (let i: uint32 = 0; i < from.count; i += 1) {
            const before = link.tree.types.item(from, i);
            if (inputs.at(i).same(before)) {
                const after = this.apply(link, before);
                inputs.replace(i, after);
            }
            changed = changed || !inputs.at(i).same(before);
        }
        if (!changed) {
            return type;
        }
        const run = link.tree.types.run(inputs);
        return link.tree.types.add(new Type(name, run));
    }
}

export function objectOrigins(link: mut<Link>, type: TypeId, value: Id<Type>, record: Id<Type> | null): Id<Type> {
    let offset = new Projection(type, null, false);
    offset.whole = true;
    offset.record = record;
    return offset.apply(link, value);
}

export function fieldOrigins(link: mut<Link>, owner: TypeId, field: uint32, type: Id<Type>): Id<Type> {
    if (link.names.families.changes.count(owner) === 0) {
        return type;
    }
    let offset = new Projection(owner, field, false);
    return offset.apply(link, type);
}

function destination(link: Link, body: SelectedBody, input: BindingRef): uint32 | null {
    const rows = link.program.types.binding(body.signature.result.origins);
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const loan = rows.at(i);
        const position = loan.parameter;
        if (
            position === null ||
            loan.fieldCount() === 0 ||
            rowAt(body.signature.parameters, position).position !== input.position
        ) {
            continue;
        }
        const step = rows.field(i, 0);
        const field = link.names.families.changes.field(body.signature.result.type, step.position);
        if (field !== null) {
            return field;
        }
    }
    return null;
}

export function storedOrigin(link: mut<Link>, body: SelectedBody, input: BindingRef): Id<Type> | null {
    const field = destination(link, body, input);
    if (field === null) {
        return null;
    }
    let offset = new Projection(body.signature.result.type, field, false);
    return offset.next(link);
}

export function inputOrigins(link: mut<Link>, body: SelectedBody, input: BindingRef, type: Id<Type>): Id<Type> {
    const field = destination(link, body, input);
    let offset = new Projection(body.signature.result.type, field, body.binding(input).mode.mutable());
    return offset.apply(link, type);
}
