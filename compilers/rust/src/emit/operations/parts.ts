import type { ClassLayout } from "@core/storage/layout";
import type { Slot } from "@core/storage/slot";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { OperationId } from "@core/operations/operation";
import { pattern } from "@program/reads/pattern";
import { fieldPath } from "../../layout/packed.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Unpack, UnpackList } from "@core/operations/parts";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray } from "@types/domains/domains";
import { Forms } from "../types/typing.js";
import { lift } from "../values/union.js";
import { Builtin, type Expression } from "../../tree/expression.js";
import { BindingPattern, Decompose, Destination, Remainder } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function parts(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    id: OperationId,
): Decompose | null {
    const row = code.body.row(id).operation;
    if (!is<Unpack>(row) && !is<UnpackList>(row)) {
        return null;
    }
    const source = is<Unpack>(row) ? row.value : row.value;
    const owner = taken(tree, frame, program, source);
    if (owner === null) {
        return null;
    }
    const type = code.body.slot(source).type;
    let named = new IdList<Destination>();
    if (is<Unpack>(row)) {
        for (let i: uint32 = 0; i < row.parts.count; i += 1) {
            const slot = code.body.at(row.parts, i);
            named.append(
                tree.destinations.add(
                    new Destination(0, frame.name(slot), null, fieldPath(program, frame.layout.fields, type, i)),
                ),
            );
        }
        const layout: borrow<ClassLayout | null> = program.classLayout(type);
        const foreign = layout !== null && layout.form.external !== null;
        const shape =
            foreign || program.packed(type) !== null
                ? null
                : binding(tree, frame, id, named, frame.layout.structs.path(type));
        return new Decompose(owner, tree.destinations.run(named), null, 0, shape);
    }
    const gaps = pattern(code.body, id);
    const element = program.types.argument(type, 0);
    const empty = tree.expressions.run(new IdList<Expression>());
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const part = code.body.element(code.body.at(row.named, i));
        const output = code.body.slot(part.slot).type;
        let value: Id<Expression> | null = null;
        if (row.count !== null) {
            const next = tree.expressions.add(new Builtin("ts0_items.next", empty, false));
            value = lift(tree, new Forms(program, frame.layout), element, output, next);
        }
        const gap = gaps.at(i);
        const after = gap.after;
        if (after === null) {
            return null;
        }
        named.append(tree.destinations.add(new Destination(after - gap.first, frame.name(part.slot), value, "")));
    }
    const count = row.count;
    const last = gaps.at(row.named.count);
    const skipped = last.destination;
    const end = last.after;
    const tail = end === null ? null : gaps.at(row.named.count + 1).destination;
    const fixed = skipped !== null && program.types.kind(code.body.slot(skipped).type).same(kindArray);
    const rest = new Remainder(
        count === null ? null : frame.name(count),
        skipped === null ? null : frame.name(skipped),
        tail === null ? null : frame.name(tail),
        fixed,
        end === null ? 0 : end - last.first,
    );
    const shape = exhaustive(program, type, row, rest) ? binding(tree, frame, id, named, null) : null;
    return new Decompose(owner, tree.destinations.run(named), rest, end ?? 0, shape);
}

function exhaustive(program: Program, type: TypeId, row: UnpackList, rest: Remainder): boolean {
    if (rest.count !== null || rest.skipped !== null || rest.tail !== null || row.width !== row.named.count) {
        return false;
    }
    if (!program.types.kind(type).same(kindArray)) {
        return false;
    }
    const extent = program.types.size(program.types.extent(type));
    return extent !== null && extent === row.width;
}

function binding(
    tree: mut<Tree>,
    frame: Frame,
    id: OperationId,
    names: IdList<Destination>,
    structure: string | null,
): BindingPattern | null {
    if (names.count() === 0) {
        return null;
    }
    let declare = true;
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        const part = tree.destinations.at(names.at(i));
        const target = tree.bindings.at(part.target);
        if (part.gap !== 0 || part.next !== null || target.manual || target.capture !== null) {
            return null;
        }
        if (!frame.uses.binds(new Id<Slot>(part.target.position - frame.first), id)) {
            declare = false;
        }
    }
    if (declare) {
        for (let i: uint32 = 0; i < names.count(); i += 1) {
            const target = tree.destinations.at(names.at(i)).target;
            tree.bindPattern(target);
        }
    }
    return new BindingPattern(structure, declare);
}
