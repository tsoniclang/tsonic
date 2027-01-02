import type { Source } from "../frame/source.js";
import { evaluated } from "../types/evaluations.js";
import { Computed, SymbolicLiteral } from "@program/targets/control/events";
import { type OpenNumber } from "@types/builtins/open-numbers";
import { lengthValue, writtenNumber } from "./number.js";
import { parameter, scalarName } from "../types/generic.js";
import { constantWord, publicWord } from "../../selection/names.js";
import { unitLength } from "@platform/strings";
import type { OutputModules } from "../../selection/modules.js";
import type { Layout } from "../../layout/layout.js";
import { activeType } from "@program/types/type-contents";
import { internal } from "../../selection/diagnostic.js";
import { concat, decimal } from "../../platform/format.js";
import type { Program } from "@program/rows/program";
import { IdList } from "@base/identity/list";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { siteOf, type Refusal } from "@program/targets/refusal";
import { StaticValue } from "../../tree/item.js";
import { Type } from "../../tree/type.js";
import {
    Global,
    type Expression,
    Filled,
    Initializer,
    ObjectValue,
    Optional,
    TextValue,
    Vector,
} from "../../tree/expression.js";
import { Forms, valueType } from "../types/typing.js";
import { Id } from "@base/identity/id";
import { plain } from "../adapters/plain.js";

import {
    CallableConstant,
    AbsentConstant,
    AggregateConstant,
    FilledConstant,
    type Constant,
    type ConstantId,
    ScalarConstant,
    StaticConstant,
    TextConstant,
} from "@core/storage/constant";
import { type owned, is, type borrow, type mut, type uint32 } from "@platform/core";
import { kindArray, kindUInt32, kindChar, kindBoolean, kindList, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { pack } from "./arm.js";
import { nullable } from "../../layout/union.js";
import { initializer } from "../types/packing.js";
import { needsStride } from "../../layout/class.js";
import { scalarType } from "../../layout/shape.js";

import { smallLiteral, Literal } from "../../tree/literal.js";
import type { Tree } from "../../tree/tree.js";

export function constantInput(tree: mut<Tree>, page: Source, id: ConstantId | SymbolicLiteral): Id<Expression> | null {
    if (!is<SymbolicLiteral>(id)) {
        return constant(tree, new Forms(page.program, page.layout), id);
    }
    const value = id.value;
    if (is<Computed>(value)) {
        return evaluated(tree, page, value);
    }
    if (is<OpenNumber>(value)) {
        return writtenNumber(tree, value, scalarName(page, value.type));
    }
    if (is<StaticConstant>(value)) {
        const body = page.body.id;
        const root = is<Id<InstanceKey>>(body) ? body : page.program.closure(body).owner;
        const slot = page.layout.families.binder(page.program, root, value.term);
        if (slot !== null) {
            const name = parameter(slot).name;
            const read = tree.expressions.add(new Global(name, false));
            return page.program.types.kind(value.type).same(kindUInt32) ? lengthValue(tree, read) : read;
        }
    }
    return null;
}

export function constant(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    let init = new Initialization();
    return valueOf(tree, forms, id, init);
}

class Initialization {
    lazy: boolean;
    constructor() {
        this.lazy = false;
    }
}

function valueOf(tree: mut<Tree>, forms: Forms, id: ConstantId, init: mut<Initialization>): Id<Expression> | null {
    const program: borrow<Program> = forms.program;
    const row = program.value(id);
    if (is<AbsentConstant>(row)) {
        return tree.expressions.add(new Optional(null));
    }
    if (is<CallableConstant>(row)) {
        const item = plain(forms, row.type, row.target);
        if (!item.form.pointer) {
            tree.usage.plain(item.alias);
            init.lazy = true;
        }
        return tree.expressions.add(item);
    }
    if (is<AggregateConstant>(row)) {
        return aggregate(tree, forms, row, init);
    }
    if (is<TextConstant>(row)) {
        init.lazy = true;
        return tree.expressions.add(new TextValue(row.value, true));
    }
    if (is<FilledConstant>(row)) {
        return filled(tree, forms, row.type, row, init);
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

function aggregate(
    tree: mut<Tree>,
    forms: Forms,
    row: AggregateConstant,
    init: mut<Initialization>,
): Id<Expression> | null {
    const program: borrow<Program> = forms.program;
    if (program.types.kind(row.type).same(kindUnion)) {
        const part = program.at(row.components, 0);
        if (is<AbsentConstant>(program.value(part))) {
            return tree.expressions.add(new Optional(null));
        }
        const value = valueOf(tree, forms, part, init);
        if (value === null) {
            return null;
        }
        const arm = activeType(program, row.type, part);
        if (arm === null) {
            return null;
        }
        if (forms.layout.boxes.has(arm)) {
            init.lazy = true;
        }
        return pack(tree, forms, row.type, arm, value);
    }
    const fixed = program.types.kind(row.type).same(kindArray);
    const sequence = fixed || program.types.kind(row.type).same(kindList);
    if (!sequence && program.fieldsOf(row.type) === null) {
        return null;
    }
    let values = new IdList<Expression>();
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < row.components.count; i += 1) {
        const value = valueOf(tree, forms, program.at(row.components, i), init);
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
        if (!fixed) {
            init.lazy = true;
        }
        return tree.expressions.add(new Vector(items, fixed));
    }
    return structure(tree, forms, row.type, fields);
}

function structure(tree: mut<Tree>, forms: Forms, type: TypeId, fields: IdList<Initializer>): Id<Expression> {
    const parts = tree.initializers.run(fields);
    const path = forms.layout.structs.path(type);
    tree.usage.name(path);
    return tree.expressions.add(
        new ObjectValue(
            path,
            parts,
            needsStride(forms.program, forms.layout.boxes, type),
            forms.layout.families.marker(forms.program, forms.layout.fields, type),
            null,
        ),
    );
}

// Keep the sparse representation. A very large extent does not grow the source.
export function zeros(tree: mut<Tree>, forms: Forms, type: TypeId, row: FilledConstant | null): Id<Expression> | null {
    let init = new Initialization();
    return filled(tree, forms, type, row, init);
}

function filled(
    tree: mut<Tree>,
    forms: Forms,
    type: TypeId,
    row: FilledConstant | null,
    init: mut<Initialization>,
): Id<Expression> | null {
    const program: borrow<Program> = forms.program;
    if (program.types.kind(type).same(kindUnion) && nullable(program, type)) {
        return tree.expressions.add(new Optional(null));
    }
    const kind = program.types.kind(type);
    if (!kind.same(kindArray)) {
        const members = program.fieldsOf(type);
        if (members !== null) {
            let fields = new IdList<Initializer>();
            for (let i: uint32 = 0; i < members.count; i += 1) {
                const member = program.field(program.at(members, i));
                const part = filled(tree, forms, member.type, null, init);
                if (part === null) {
                    return null;
                }
                const field = initializer(tree, forms, type, i, part);
                fields.append(tree.initializers.add(field));
            }
            return structure(tree, forms, type, fields);
        }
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
    const initial = filled(tree, forms, program.types.argument(type, 0), null, init);
    if (initial === null) {
        return null;
    }
    let changes = new IdList<Initializer>();
    if (row !== null) {
        for (let i: uint32 = 0; i < row.changes.count; i += 1) {
            const change = program.component(program.at(row.changes, i));
            const value = valueOf(tree, forms, change.value, init);
            if (value === null) {
                return null;
            }
            changes.append(tree.initializers.add(new Initializer(decimal(change.position), value)));
        }
    }
    const run = tree.initializers.run(changes);
    return tree.expressions.add(new Filled(initial, count, run));
}

export function globals(
    tree: mut<Tree>,
    program: Program,
    layout: mut<Layout>,
    modules: mut<OutputModules>,
): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(layout.selection.facts.demand); i += 1) {
        const demand = rowAt(layout.selection.facts.demand, i);
        const subject = demand.subject;
        if (!is<Id<ModuleConstantKey>>(subject) || demand.reason !== "Constant") {
            continue;
        }
        const index = subject.position;
        const row = program.constant(subject);
        const forms = new Forms(program, layout);
        const type = valueType(tree, forms, row.type);
        const inline = layout.bitwise(row.type) && !layout.selection.constantLoanEscapes(subject);
        const stored =
            type === null
                ? null
                : store(tree, forms, row.value, new Storage(layout.constants.name(index), type, false), inline);
        if (stored === null) {
            return internal("module constant", siteOf(program, row.origin));
        }
        modules.declare(row.module, stored);
        if (stored.lazy) {
            layout.lazyConstants.replace(index, 1);
        }
    }
    return null;
}

class Storage {
    readonly name: string;
    readonly type: Type;
    readonly local: boolean;
    constructor(name: owned<string>, type: Type, local: boolean) {
        this.name = name;
        this.type = type;
        this.local = local;
    }
}

function store(tree: mut<Tree>, forms: Forms, id: ConstantId, slot: Storage, inline: boolean): StaticValue | null {
    let init = new Initialization();
    const row = forms.program.value(id);
    const value = is<TextConstant>(row)
        ? tree.expressions.add(new TextValue(row.value, false))
        : valueOf(tree, forms, id, init);
    if (value === null) {
        return null;
    }
    const type = is<TextConstant>(row)
        ? new Type("&", tree.types.add(new Type("str", null, null, null)), null, null)
        : slot.type;
    let item = new StaticValue(slot.name, type, value, init.lazy, inline && !init.lazy);
    item.local = slot.local;
    if (slot.local) {
        tree.items.add(item);
    }
    return item;
}

function staticStem(row: Constant): string {
    if (is<TextConstant>(row)) {
        if (row.value === "") {
            return "EMPTY_TEXT";
        }
        if (unitLength(row.value) > 48) {
            return "TEXT";
        }
        const words = constantWord(publicWord(row.value), true);
        return words === "" || words === "__" ? "TEXT" : concat("TEXT_", words);
    }
    if (is<AbsentConstant>(row)) {
        return "ABSENT";
    }
    if (is<ScalarConstant>(row)) {
        return "SCALAR";
    }
    if (is<CallableConstant>(row)) {
        return "CALLABLE";
    }
    return "AGGREGATE";
}

// The callee can return a loan into this argument. Give each distinct
// anonymous constant one stable home in the module which lends it.
export function stable(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    const previous = tree.constants.lookup(id.position, 0);
    if (previous !== null) {
        return new Id<Expression>(previous);
    }
    const row = forms.program.value(id);
    const stored = constantType(row);
    if (stored === null && !is<TextConstant>(row)) {
        return null;
    }
    const type = stored === null ? new Type("String", null, null, null) : valueType(tree, forms, stored);
    if (type === null) {
        return null;
    }
    const name = tree.staticName(staticStem(row));
    const item = store(tree, forms, id, new Storage(name, type, true), false);
    if (item === null) {
        return null;
    }
    const result = tree.expressions.add(new Global(name, item.lazy));
    if (is<TextConstant>(row)) {
        tree.referenceResult(result);
    }
    tree.constants.insert(id.position, 0, result.position);
    return result;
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
    return null;
}
