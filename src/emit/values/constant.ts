import type { Shapes } from "../../layout/size.js";
import { Assign } from "../../tree/statement.js";
import { type Expression, Invoke, Reference } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { type Constant, CallableConstant, PatternConstant, TextConstant, AbsentConstant, AggregateConstant, FilledConstant, type ConstantId, ScalarConstant } from "@core/storage/constant";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import { kindRegExp, kindArray, kindList, kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { ownStruct } from "../../layout/class.js";
import { armTag, tagged } from "../../layout/union.js";
import { plainType, sequenceType } from "../../layout/shape.js";
import { PatternLiteral, TextLiteral, Aggregate, Literal, type Operand } from "../../tree/expression.js";
import { Data, type Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";

export function constants(program: Program, reach: Reach, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    let emitted = new Set<uint32>();
    for (let i: uint32 = 0; i < reach.constants.count(); i += 1) {
        if (reach.constants.at(i) === 0) continue;
        const row = program.rows.moduleConstants.at(new Id<ModuleConstantKey>(i));
        if (emitted.has(row.value.position)) continue;
        emitted.add(row.value.position);
        const type = layout.select(program, row.type);
        const value = constantOperand(layout.shapes, row.value);
        if (type === null || value === null) {
            return unsupported("CSHARP", "module constant storage", siteOf(program, row.origin));
        }
        tree.constants.add(new Data(row.value.position, type, move(value)));
    }
    return null;
}

// A constant passed by reference needs a stable cell even without a module declaration.
export function lentConstants(program: Program, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    let emitted = new Set<uint32>();
    for (const cell of tree.constants) emitted.add(cell.id);
    let wanted = new Set<uint32>();
    for (const method of tree.methods) {
        for (const row of method.statements) {
            if (!is<Assign>(row)) continue;
            const value: borrow<Expression> = row.value;
            if (is<Reference>(value) && value.constant) wanted.add(value.slot);
            if (!is<Invoke>(value)) continue;
            for (const input of value.arguments) {
                if (is<Reference>(input) && input.constant) wanted.add(input.slot);
            }
        }
    }
    for (const position of wanted) {
        if (emitted.has(position)) continue;
        const id = new Id<Constant>(position);
        const type = constantType(program, layout, id);
        const value = constantOperand(layout.shapes, id);
        if (type === null || value === null) return unsupported("CSHARP", "lent constant storage", null);
        tree.constants.add(new Data(position, type, move(value)));
    }
    return null;
}

function constantType(program: Program, layout: mut<Layout>, id: ConstantId): Type | null {
    const row = program.rows.constants.at(id);
    if (is<PatternConstant>(row)) return new Type("Pattern");
    if (is<TextConstant>(row)) return new Type("Text");
    if (is<ScalarConstant>(row) || is<AggregateConstant>(row) || is<AbsentConstant>(row) ||
        is<CallableConstant>(row) || is<FilledConstant>(row)) return layout.select(program, row.type);
    return null;
}

function active(program: Program, type: TypeId, id: ConstantId): TypeId | null {
    const value = program.rows.constants.at(id);
    if (is<PatternConstant>(value)) return value.type;
    if (is<ScalarConstant>(value) || is<AggregateConstant>(value) || is<FilledConstant>(value) || is<AbsentConstant>(value)) return value.type;
    if (is<TextConstant>(value)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            if (program.types.kind(arm).same(kindString)) return arm;
        }
    }
    return null;
}

export function zeroArray(shapes: Shapes, id: TypeId): Aggregate | null {
    const program: borrow<Program> = shapes.program;
    const type = sequenceType(shapes, id);
    const size = program.types.size(program.types.extent(id));
    if (type === null || type.policy !== null || size === null) return null;
    let result = new Aggregate(type);
    result.extent = size;
    const inner = program.types.argument(id, 0);
    if (size !== 0 && program.types.kind(inner).same(kindArray)) {
        const seed = zeroArray(shapes, inner);
        if (seed === null) return null;
        result.fill = true;
        result.items.add(move(seed));
    }
    return move(result);
}

function array(shapes: Shapes, row: AggregateConstant | FilledConstant): Aggregate | null {
    const program: borrow<Program> = shapes.program;
    const type = sequenceType(shapes, row.type);
    const pattern = program.types.kind(program.types.argument(row.type, 0)).same(kindRegExp);
    if (type === null || type.policy !== null && !pattern && (is<FilledConstant>(row) || row.components.count !== 0)) return null;
    let result = is<FilledConstant>(row) ? zeroArray(shapes, row.type) : new Aggregate(type);
    if (result === null) return null;
    if (is<AggregateConstant>(row)) result.extent = row.components.count;
    if (is<FilledConstant>(row)) {
        for (let i: uint32 = 0; i < row.changes.count; i += 1) {
            const change = program.rows.changes.at(program.rows.pool.at(row.changes, i));
            const value = constantOperand(shapes, change.value);
            if (value === null) return null;
            result.indices.add(change.position);
            result.items.add(move(value));
        }
    } else {
        for (let i: uint32 = 0; i < row.components.count; i += 1) {
            const value = constantOperand(shapes, program.rows.pool.at(row.components, i));
            if (value === null) return null;
            result.indices.add(i);
            result.items.add(move(value));
        }
    }
    return move(result);
}

export function constantOperand(shapes: Shapes, id: ConstantId): Operand | null {
    const program: borrow<Program> = shapes.program;
    const row = program.rows.constants.at(id);
    if (is<CallableConstant>(row)) {
        const target = row.target;
        return new Literal(new Type("Binding"), is<Id<InstanceKey>>(target) ? 0 : 1, target.position);
    }
    if (is<PatternConstant>(row)) {
        const flags = row.value.flags;
        return new PatternLiteral(id.position, row.value.text, flags.ignoresCase, flags.everyLine, flags.dotAll);
    }
    if (is<TextConstant>(row)) return new TextLiteral(id.position, row.value);
    if (is<AbsentConstant>(row)) return new Literal(new Type("byte"), 0, 0);
    if (is<ScalarConstant>(row)) {
        const type = plainType(row.value.kind);
        if (type === null) return null;
        return new Literal(type, row.value.bits.high, row.value.bits.low);
    }
    if (is<FilledConstant>(row)) return array(shapes, row);
    if (!is<AggregateConstant>(row) || program.rows.shared(row.type)) return null;
    if (program.types.kind(row.type).same(kindArray) || program.types.kind(row.type).same(kindList)) return array(shapes, row);
    let aggregate = new Aggregate(new Type(`T${row.type.position}`));
    if (tagged(program, row.type)) {
        const child = active(program, row.type, program.rows.pool.at(row.components, 0));
        if (child === null) return null;
        aggregate.armIndex = armTag(program, child);
    } else if (!ownStruct(program, row.type)) return null;
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const item = constantOperand(shapes, program.rows.pool.at(row.components, i));
        if (item === null) return null;
        aggregate.items.add(move(item));
    }
    return move(aggregate);
}
