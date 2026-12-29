import { aggregateType } from "../../layout/shape.js";
import { activeType } from "@program/types/type-contents";
import { rowAt, rowCount } from "@platform/list";
import { internal } from "../../selection/diagnostic.js";
import type { Shapes } from "../../layout/size.js";
import { Assign } from "../../tree/statement.js";
import { type Expression, Invoke, Reference } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import {
    type Constant,
    CallableConstant,
    TextConstant,
    AbsentConstant,
    AggregateConstant,
    FilledConstant,
    type ConstantId,
    ScalarConstant,
} from "@core/storage/constant";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { siteOf, type Refusal } from "@program/targets/refusal";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { identity, ownStruct } from "../../layout/class.js";
import { armTag, tagged } from "../../layout/union.js";
import { scalarLiteral, sequenceType } from "../../layout/shape.js";
import { TextLiteral, Aggregate, localLiteral, type Operand } from "../../tree/expression.js";
import { Data, type Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";

export function constants(program: Program, selected: Selection, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    let emitted = new Set<uint32>();
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const need = rowAt(selected.demand, i);
        const id = need.subject;
        if (need.reason !== "Constant" || !is<Id<ModuleConstantKey>>(id)) {
            continue;
        }
        const row = program.constant(id);
        if (emitted.contains(row.value.position)) {
            continue;
        }
        emitted.insert(row.value.position);
        const type = layout.select(program, row.type);
        const value = constantOperand(layout.shapes, row.value);
        if (type === null || value === null) {
            return internal("module constant storage", siteOf(program, row.origin));
        }
        tree.constants.push(new Data(row.value.position, type, move(value)));
    }
    return null;
}

// A constant passed by reference needs a stable cell even without a module declaration.
export function lentConstants(program: Program, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    let emitted = new Set<uint32>();
    for (const cell of tree.constants) {
        emitted.insert(cell.id);
    }
    let wanted = new Set<uint32>();
    for (const method of tree.methods) {
        for (const row of method.nodes) {
            if (!is<Assign>(row)) {
                continue;
            }
            const value: borrow<Expression> = row.value;
            if (is<Reference>(value) && value.constant) {
                wanted.insert(value.slot);
            }
            if (!is<Invoke>(value)) {
                continue;
            }
            for (const input of value.arguments) {
                if (is<Reference>(input) && input.constant) {
                    wanted.insert(input.slot);
                }
            }
        }
    }
    for (const position of wanted) {
        if (emitted.contains(position)) {
            continue;
        }
        const id = new Id<Constant>(position);
        const type = constantType(program, layout, id);
        const value = constantOperand(layout.shapes, id);
        if (type === null || value === null) {
            return internal("lent constant storage", null);
        }
        tree.constants.push(new Data(position, type, move(value)));
    }
    return null;
}

function constantType(program: Program, layout: mut<Layout>, id: ConstantId): Type | null {
    const row = program.value(id);
    if (is<TextConstant>(row)) {
        return new Type("global::Tsonic.Runtime.Text");
    }
    if (
        is<ScalarConstant>(row) ||
        is<AggregateConstant>(row) ||
        is<AbsentConstant>(row) ||
        is<CallableConstant>(row) ||
        is<FilledConstant>(row)
    ) {
        return layout.select(program, row.type);
    }
    return null;
}

export function zeroArray(shapes: Shapes, id: TypeId): Aggregate | null {
    const program: borrow<Program> = shapes.program;
    const type = sequenceType(shapes, id);
    const size = program.types.size(program.types.extent(id));
    if (type === null || size === null) {
        return null;
    }
    let result = new Aggregate(type);
    result.extent = size;
    const inner = program.types.argument(id, 0);
    if (size !== 0 && program.types.kind(inner).same(kindArray)) {
        const seed = zeroArray(shapes, inner);
        if (seed === null) {
            return null;
        }
        result.fill = true;
        result.items.push(move(seed));
    }
    return move(result);
}

function array(shapes: Shapes, row: AggregateConstant | FilledConstant): Aggregate | null {
    const program: borrow<Program> = shapes.program;
    const type = sequenceType(shapes, row.type);
    if (type === null) {
        return null;
    }
    // Initial transfers a fresh claim, ending any displaced default. Only
    // nested zero arrays need a seed. Null is the zero tag of every union.
    let result = is<FilledConstant>(row) ? zeroArray(shapes, row.type) : new Aggregate(type);
    if (result === null) {
        return null;
    }
    if (is<AggregateConstant>(row)) {
        result.extent = row.components.count;
    }
    if (is<FilledConstant>(row)) {
        for (let i: uint32 = 0; i < row.changes.count; i += 1) {
            const change = program.component(program.at(row.changes, i));
            const value = constantOperand(shapes, change.value);
            if (value === null) {
                return null;
            }
            result.indices.push(change.position);
            result.items.push(move(value));
        }
    } else {
        for (let i: uint32 = 0; i < row.components.count; i += 1) {
            const value = constantOperand(shapes, program.at(row.components, i));
            if (value === null) {
                return null;
            }
            result.indices.push(i);
            result.items.push(move(value));
        }
    }
    return move(result);
}

export function constantOperand(shapes: Shapes, id: ConstantId): Operand | null {
    const program: borrow<Program> = shapes.program;
    const row = program.value(id);
    if (is<CallableConstant>(row)) {
        const target = row.target;
        return localLiteral(
            new Type("global::Tsonic.Runtime.Binding"),
            is<Id<InstanceKey>>(target) ? 0 : 1,
            target.position,
        );
    }
    if (is<TextConstant>(row)) {
        return new TextLiteral(id.position, row.value);
    }
    if (is<AbsentConstant>(row)) {
        return localLiteral(new Type("byte"), 0, 0);
    }
    if (is<ScalarConstant>(row)) {
        return scalarLiteral(row.value);
    }
    if (is<FilledConstant>(row)) {
        return array(shapes, row);
    }
    if (!is<AggregateConstant>(row) || identity(program, row.type)) {
        return null;
    }
    if (program.types.kind(row.type).same(kindArray) || program.types.kind(row.type).same(kindList)) {
        return array(shapes, row);
    }
    let aggregate = new Aggregate(new Type(aggregateType(shapes, row.type).keyword));
    if (tagged(program, row.type)) {
        const child = activeType(program, row.type, id);
        if (child === null) {
            return null;
        }
        aggregate.armIndex = armTag(program, child);
    } else if (!ownStruct(program, row.type)) {
        return null;
    }
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const item = constantOperand(shapes, program.at(row.components, i));
        if (item === null) {
            return null;
        }
        aggregate.items.push(move(item));
    }
    return move(aggregate);
}
