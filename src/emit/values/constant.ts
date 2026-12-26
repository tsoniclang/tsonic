import { IdList } from "@base/identity/list";
import type { Id } from "@base/identity/id";
import { AbsentConstant, AggregateConstant, FilledConstant, type ConstantId, ScalarConstant, TextConstant } from "@core/storage/constant";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindBoolean } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { structPath } from "../../layout/class.js";
import { scalarType } from "../../layout/shape.js";
import { type Expression, Filled, Initializer, ObjectValue, Optional, TextValue, Vector } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import type { Tree } from "../../tree/tree.js";

export function constant(tree: mut<Tree>, program: Program, id: ConstantId): Id<Expression> | null {
    const row = program.rows.constants.at(id);
    if (is<AggregateConstant>(row)) return aggregate(tree, program, row);
    if (is<FilledConstant>(row)) return zeros(tree, program, row.type, row);
    if (is<TextConstant>(row)) return tree.expressions.add(new TextValue(row.value, true));
    if (!is<ScalarConstant>(row)) return null;
    const type = scalarType(row.value.kind);
    if (type === null) return null;
    return tree.expressions.add(new Literal(type, row.value.bits.high, row.value.bits.low));
}

function aggregate(tree: mut<Tree>, program: Program, row: AggregateConstant): Id<Expression> | null {
    if (onlyArm(program, row.type) !== null) {
        const part = program.rows.pool.at(row.components, 0);
        if (is<AbsentConstant>(program.rows.constants.at(part))) return tree.expressions.add(new Optional(null));
        const value = constant(tree, program, part);
        if (value === null) return null;
        return tree.expressions.add(new Optional(value));
    }
    const fixed = program.types.kind(row.type).same(kindArray);
    if (!fixed && program.rows.fieldsOf(row.type) === null) return null;
    let values = new IdList<Expression>();
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const value = constant(tree, program, program.rows.pool.at(row.components, i));
        if (value === null) return null;
        if (fixed) values.append(value);
        else fields.append(tree.initializers.add(new Initializer(i, value)));
    }
    if (fixed) {
        const items = tree.expressions.run(values);
        return tree.expressions.add(new Vector(items, true));
    }
    const parts = tree.initializers.run(fields);
    return tree.expressions.add(new ObjectValue(structPath(row.type), parts));
}

// Keep the sparse representation. A very large extent does not grow the source.
export function zeros(tree: mut<Tree>, program: Program, type: TypeId, row: FilledConstant | null): Id<Expression> | null {
    if (onlyArm(program, type) !== null) return tree.expressions.add(new Optional(null));
    const kind = program.types.kind(type);
    if (!kind.same(kindArray)) {
        if (!kind.numeric() && !kind.same(kindBoolean)) return null;
        const scalar = scalarType(kind);
        if (scalar === null) return null;
        return tree.expressions.add(new Literal(scalar, 0, 0));
    }
    const count = program.types.size(program.types.extent(type));
    if (count === null) return null;
    const initial = zeros(tree, program, program.types.argument(type, 0), null);
    if (initial === null) return null;
    let changes = new IdList<Initializer>();
    if (row !== null) {
        for (let i: uint32 = 0; i < row.changes.count; i += 1) {
            const change = program.rows.changes.at(program.rows.pool.at(row.changes, i));
            const value = constant(tree, program, change.value);
            if (value === null) return null;
            changes.append(tree.initializers.add(new Initializer(change.position, value)));
        }
    }
    const run = tree.initializers.run(changes);
    return tree.expressions.add(new Filled(initial, count, run));
}
