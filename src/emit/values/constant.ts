import { wholeSlot } from "@core/bodies/fillers";
import { Write } from "@core/operations/transfer";
import { BodyList } from "@program/rows/body-list";
import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import { type Constant, CallableConstant, TextConstant, AbsentConstant, AggregateConstant, FilledConstant, type ConstantId, ScalarConstant } from "@core/storage/constant";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import { kindArray, kindList, kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { ownStruct } from "../../layout/class.js";
import { armTag, tagged } from "../../layout/union.js";
import { plainType, sequenceType } from "../../layout/shape.js";
import { TextLiteral, Aggregate, Literal, type Operand } from "../../tree/expression.js";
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
        const value = constantOperand(program, row.value);
        if (type === null || type.keyword === "Fault" || value === null) {
            return unsupported("CSHARP", "module constant storage", siteOf(program, row.origin));
        }
        tree.constants.add(new Data(row.value.position, type, move(value)));
    }
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) {
        const code: borrow<Verified> = bodies.code(program, reach.bodies.at(i));
        for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
            const operation = code.body.rows.operations.at(point);
            const write = operation.operation;
            if (!is<Write>(write)) continue;
            const id = write.value;
            if (!is<Id<Constant>>(id) || emitted.has(id.position)) continue;
            const slot = wholeSlot(code.body.rows, write.place);
            if (slot === null || !code.body.rows.slots.at(slot).content.read()) continue;
            const type = layout.select(program, code.body.rows.slots.at(slot).type);
            const value = constantOperand(program, id);
            if (type === null || type.keyword === "Fault" || value === null) {
                return unsupported("CSHARP", "lent constant", siteOf(program, operation.origin));
            }
            emitted.add(id.position);
            tree.constants.add(new Data(id.position, type, move(value)));
        }
    }
    return null;
}

function active(program: Program, type: TypeId, id: ConstantId): TypeId | null {
    const value = program.rows.constants.at(id);
    if (is<ScalarConstant>(value) || is<AggregateConstant>(value) || is<AbsentConstant>(value)) return value.type;
    if (is<TextConstant>(value)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            if (program.types.kind(arm).same(kindString)) return arm;
        }
    }
    return null;
}

export function zeroArray(program: Program, id: TypeId): Aggregate | null {
    const type = sequenceType(program, id);
    const size = program.types.size(program.types.extent(id));
    if (type === null || type.policy !== null || size === null) return null;
    let result = new Aggregate(type);
    result.extent = size;
    const inner = program.types.argument(id, 0);
    if (size !== 0 && program.types.kind(inner).same(kindArray)) {
        const seed = zeroArray(program, inner);
        if (seed === null) return null;
        result.fill = true;
        result.items.add(move(seed));
    }
    return move(result);
}

function array(program: Program, row: AggregateConstant | FilledConstant): Aggregate | null {
    const type = sequenceType(program, row.type);
    if (type === null || type.policy !== null && (is<FilledConstant>(row) || row.components.count !== 0)) return null;
    let result = is<FilledConstant>(row) ? zeroArray(program, row.type) : new Aggregate(type);
    if (result === null) return null;
    if (is<AggregateConstant>(row)) result.extent = row.components.count;
    if (is<FilledConstant>(row)) {
        for (let i: uint32 = 0; i < row.changes.count; i += 1) {
            const change = program.rows.changes.at(program.rows.pool.at(row.changes, i));
            const value = constantOperand(program, change.value);
            if (value === null) return null;
            result.indices.add(change.position);
            result.items.add(move(value));
        }
    } else {
        for (let i: uint32 = 0; i < row.components.count; i += 1) {
            const value = constantOperand(program, program.rows.pool.at(row.components, i));
            if (value === null) return null;
            result.indices.add(i);
            result.items.add(move(value));
        }
    }
    return move(result);
}

export function constantOperand(program: Program, id: ConstantId): Operand | null {
    const row = program.rows.constants.at(id);
    if (is<CallableConstant>(row)) {
        const target = row.target;
        return is<Id<InstanceKey>>(target) ? new Literal(new Type("Binding"), 0, target.position) : null;
    }
    if (is<TextConstant>(row)) return new TextLiteral(id.position, row.value);
    if (is<AbsentConstant>(row)) return new Literal(new Type("byte"), 0, 0);
    if (is<ScalarConstant>(row)) {
        const type = plainType(row.value.kind);
        if (type === null) return null;
        return new Literal(type, row.value.bits.high, row.value.bits.low);
    }
    if (is<FilledConstant>(row)) return array(program, row);
    if (!is<AggregateConstant>(row) || program.rows.shared(row.type)) return null;
    if (program.types.kind(row.type).same(kindArray) || program.types.kind(row.type).same(kindList)) return array(program, row);
    let aggregate = new Aggregate(new Type(`T${row.type.position}`));
    if (tagged(program, row.type)) {
        const child = active(program, row.type, program.rows.pool.at(row.components, 0));
        if (child === null) return null;
        aggregate.tag = armTag(program, child);
    } else if (!ownStruct(program, row.type)) return null;
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const item = constantOperand(program, program.rows.pool.at(row.components, i));
        if (item === null) return null;
        aggregate.items.add(move(item));
    }
    return move(aggregate);
}
