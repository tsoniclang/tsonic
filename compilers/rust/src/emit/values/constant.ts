import { activeType } from "@program/types/type-contents";
import { internal } from "../../selection/diagnostic.js";
import { decimal } from "../../platform/format.js";
import type { Program } from "@program/rows/program";
import { IdList } from "@base/identity/list";
import type { ModuleConstantKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { siteOf, type Refusal } from "@program/targets/refusal";
import { StaticValue } from "../../tree/item.js";
import { Type } from "../../tree/type.js";
import { Builtin, Global, PatternValue, FunctionValue } from "../../tree/expression.js";
import { type Forms, valueType } from "../types/typing.js";
import { Id } from "@base/identity/id";
import { plain } from "../adapters/plain.js";
import { literalPattern } from "./pattern.js";
import {
    PatternConstant,
    CallableConstant,
    AbsentConstant,
    AggregateConstant,
    FilledConstant,
    type Constant,
    type ConstantId,
    ScalarConstant,
    TextConstant,
} from "@core/storage/constant";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { kindArray, kindChar, kindBoolean, kindList, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { pack } from "./arm.js";
import { nullable } from "../../layout/union.js";
import { initializer } from "../types/packing.js";
import { identity } from "../../layout/class.js";
import { scalarType } from "../../layout/shape.js";
import {
    type Expression,
    Filled,
    Initializer,
    ObjectValue,
    Optional,
    TextValue,
    Vector,
} from "../../tree/expression.js";
import { smallLiteral, Literal } from "../../tree/literal.js";
import type { Tree } from "../../tree/tree.js";

export function constant(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    const program: borrow<Program> = forms.program;
    const row = program.value(id);
    if (is<AbsentConstant>(row)) {
        return tree.expressions.add(new Optional(null));
    }
    if (is<PatternConstant>(row)) {
        return literalPattern(tree, program, id, row);
    }
    if (is<CallableConstant>(row)) {
        return tree.expressions.add(plain(forms, row));
    }
    if (is<AggregateConstant>(row)) {
        return aggregate(tree, forms, row);
    }
    if (is<TextConstant>(row)) {
        return tree.expressions.add(new TextValue(row.value, true));
    }
    if (is<FilledConstant>(row)) {
        return zeros(tree, forms, row.type, row);
    }
    if (!is<ScalarConstant>(row)) {
        return null;
    }
    const type = scalarType(row.value.kind);
    if (type === null) {
        return null;
    }
    return tree.expressions.add(new Literal(type, row.value.bits));
}

function aggregate(tree: mut<Tree>, forms: Forms, row: AggregateConstant): Id<Expression> | null {
    const program: borrow<Program> = forms.program;
    if (program.types.kind(row.type).same(kindUnion)) {
        const part = program.at(row.components, 0);
        if (is<AbsentConstant>(program.value(part))) {
            return tree.expressions.add(new Optional(null));
        }
        const value = constant(tree, forms, part);
        if (value === null) {
            return null;
        }
        const arm = activeType(program, row.type, part);
        return arm === null ? null : pack(tree, forms, row.type, arm, value);
    }
    const fixed = program.types.kind(row.type).same(kindArray);
    const sequence = fixed || program.types.kind(row.type).same(kindList);
    if (!sequence && program.fieldsOf(row.type) === null) {
        return null;
    }
    let values = new IdList<Expression>();
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const value = constant(tree, forms, program.at(row.components, i));
        if (value === null) {
            return null;
        }
        if (sequence) {
            values.append(value);
        } else {
            const field = initializer(tree, forms, row.type, i, value);
            fields.append(tree.initializers.add(field));
        }
    }
    if (sequence) {
        const items = tree.expressions.run(values);
        return tree.expressions.add(new Vector(items, fixed));
    }
    const parts = tree.initializers.run(fields);
    return tree.expressions.add(
        new ObjectValue(forms.layout.structs.path(row.type), parts, identity(program, row.type)),
    );
}

// Keep the sparse representation. A very large extent does not grow the source.
export function zeros(tree: mut<Tree>, forms: Forms, type: TypeId, row: FilledConstant | null): Id<Expression> | null {
    const program: borrow<Program> = forms.program;
    if (program.types.kind(type).same(kindUnion) && nullable(program, type)) {
        return tree.expressions.add(new Optional(null));
    }
    const kind = program.types.kind(type);
    if (!kind.same(kindArray)) {
        if (!kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean)) {
            return null;
        }
        const scalar = scalarType(kind);
        if (scalar === null) {
            return null;
        }
        return tree.expressions.add(smallLiteral(scalar, 0));
    }
    const count = program.types.size(program.types.extent(type));
    if (count === null) {
        return null;
    }
    if (count === 0) {
        const empty = tree.expressions.run(new IdList<Expression>());
        return tree.expressions.add(new Vector(empty, true));
    }
    const initial = zeros(tree, forms, program.types.argument(type, 0), null);
    if (initial === null) {
        return null;
    }
    let changes = new IdList<Initializer>();
    if (row !== null) {
        for (let i: uint32 = 0; i < row.changes.count; i += 1) {
            const change = program.component(program.at(row.changes, i));
            const value = constant(tree, forms, change.value);
            if (value === null) {
                return null;
            }
            changes.append(tree.initializers.add(new Initializer(decimal(change.position), value)));
        }
    }
    const run = tree.initializers.run(changes);
    return tree.expressions.add(new Filled(initial, count, run));
}

export function globals(tree: mut<Tree>, forms: Forms): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(forms.layout.selection.demand); i += 1) {
        const demand = rowAt(forms.layout.selection.demand, i);
        const subject = demand.subject;
        if (!is<Id<ModuleConstantKey>>(subject) || demand.reason !== "Constant") {
            continue;
        }
        const row = forms.program.constant(subject);
        const type = valueType(tree, forms, row.type);
        if (
            type === null ||
            store(tree, forms, row.value, new Storage(subject.position, type, forms.layout.fixed(row.type))) === null
        ) {
            return internal("module constant", siteOf(forms.program, row.origin));
        }
    }
    return null;
}

class Storage {
    readonly index: uint32;
    readonly type: Type;
    readonly fixed: boolean;
    constructor(index: uint32, type: Type, fixed: boolean) {
        this.index = index;
        this.type = type;
        this.fixed = fixed;
    }
}

function store(tree: mut<Tree>, forms: Forms, id: ConstantId, slot: Storage): StaticValue | null {
    const start = tree.expressions.count();
    const value = constant(tree, forms, id);
    if (value === null) {
        return null;
    }
    let lazy = false;
    for (let j = start; j < tree.expressions.count(); j += 1) {
        const expression = tree.expressions.row(j);
        if (is<Builtin>(expression) && expression.path === "tsonic_runtime::Block::new") {
            lazy = true;
        }
        if (is<FunctionValue>(expression) && !expression.form.pointer) {
            lazy = true;
        }
        if (is<PatternValue>(expression) || (is<Vector>(expression) && !expression.fixed)) {
            lazy = true;
        }
    }
    const item = new StaticValue(slot.index, slot.type, value, lazy, slot.fixed);
    tree.items.add(item);
    return item;
}

// The callee can return a loan into this argument. Give each distinct
// anonymous constant one stable home in the module which lends it.
export function stable(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    const row = forms.program.value(id);
    const stored = constantType(row);
    if (stored === null && !is<TextConstant>(row)) {
        return null;
    }
    const type = stored === null ? new Type("tsonic_runtime::Text", null, null, null) : valueType(tree, forms, stored);
    if (type === null) {
        return null;
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<StaticValue>(item) && item.index === id.position) {
            return tree.expressions.add(new Global(id.position, true, item.lazy, item.fixed));
        }
    }
    const item = store(tree, forms, id, new Storage(id.position, type, stored !== null && forms.layout.fixed(stored)));
    if (item === null) {
        return null;
    }
    return tree.expressions.add(new Global(id.position, true, item.lazy, item.fixed));
}

function constantType(row: Constant): TypeId | null {
    if (is<TextConstant>(row)) {
        return null;
    }
    if (is<ScalarConstant>(row)) {
        return row.type;
    }
    if (is<CallableConstant>(row)) {
        return row.type;
    }
    if (is<AbsentConstant>(row)) {
        return row.type;
    }
    if (is<AggregateConstant>(row)) {
        return row.type;
    }
    if (is<FilledConstant>(row)) {
        return row.type;
    }
    if (is<PatternConstant>(row)) {
        return row.type;
    }
    return null;
}
