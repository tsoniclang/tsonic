import { EntryPoints, noDriver } from "../../../src/program/rows/driver.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Table } from "../../../src/base/identity/table.js";
import {
    AbsentConstant,
    AggregateConstant,
    ChangedElement,
    type Constant,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "../../../src/core/storage/constant.js";
import { domainFloat64, domainUInt32 } from "../../../src/names/declarations/standard.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { move, type mut, type uint32 } from "../../../src/platform/core.js";
import { createList } from "../../../src/platform/list.js";
import { validateProgram } from "../../../src/program/assembly/validation.js";
import type { Site } from "../../../src/program/rows/boundary.js";
import { Program, ProgramRows } from "../../../src/program/rows/program.js";
import type { Lines } from "../../../src/source/position.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindAbsence, kindArray, kindBoolean, kindFloat64, kindString } from "../../../src/types/domains/domains.js";
import { Scalar } from "../../../src/types/domains/value.js";
import { Types } from "../../../src/types/formation/formation.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";

function array(types: mut<Types>, element: TypeId, length: uint32): TypeId {
    const size = types.constant(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, length)));
    let actuals = new IdList<TypeRow>();
    actuals.append(element);
    actuals.append(size);
    return types.library(kindArray, actuals);
}

// Unused constants have the same obligations as ones reached by an operand.
export function filled(change: string): boolean {
    let types = new Types();
    let rows = new ProgramRows();
    const flag = types.primitive(kindBoolean);
    const absent = types.primitive(kindAbsence);
    let arms = new IdList<TypeRow>();
    arms.append(flag);
    arms.append(absent);
    const maybe = types.sortedUnion(arms);
    const number = types.primitive(kindFloat64);
    let element = flag;
    let edits = new IdList<ChangedElement>();
    const yes = rows.constants.add(new ScalarConstant(flag, Scalar.logical(true)));
    let value = yes;
    if (change === "text") {
        value = rows.constants.add(new TextConstant(types.primitive(kindString), "a"));
    }
    if (change === "zero") {
        value = rows.constants.add(new ScalarConstant(flag, Scalar.logical(false)));
    }
    if (change === "wrong domain") {
        value = rows.constants.add(new ScalarConstant(flag, Scalar.number(domainUInt32, new NumericBits(0, 0, 0, 1))));
    }
    if (change === "negative zero") {
        element = number;
        value = rows.constants.add(
            new ScalarConstant(number, Scalar.number(domainFloat64, new NumericBits(0, 0, 0x8000_0000, 0))),
        );
    }
    if (change === "present false" || change === "absent") {
        element = maybe;
        const arm =
            change === "absent"
                ? rows.constants.add(new AbsentConstant(absent))
                : rows.constants.add(new ScalarConstant(flag, Scalar.logical(false)));
        value = rows.constants.add(new AggregateConstant(maybe, rows.pool.single(arm)));
    }
    if (change === "no zero") {
        element = types.primitive(kindString);
    }
    const type = array(types, element, change === "huge" ? 0xffff_ffff : 4);
    if (change !== "no zero" && change !== "all zero") {
        const position: uint32 =
            change === "past end" ? 4 : change === "huge" ? 0xffff_fffe : change === "half" ? 0 : 3;
        edits.append(rows.changes.add(new ChangedElement(position, value)));
    }
    if (change === "half") {
        edits.append(rows.changes.add(new ChangedElement(2, yes)));
    }
    rows.constants.add(new FilledConstant(change === "scalar" ? flag : type, rows.pool.run(edits)));
    return validateProgram(
        new Program(
            move(types),
            move(rows),
            new Table<Node, Site>(),
            createList<Lines>(),
            new EntryPoints(null, noDriver),
        ),
    );
}

export function dense(length: uint32, count: uint32, written: uint32, text: boolean): boolean {
    let types = new Types();
    let rows = new ProgramRows();
    const flag = types.primitive(kindBoolean);
    const type = array(types, flag, length);
    let parts = new IdList<Constant>();
    const yes = text
        ? rows.constants.add(new TextConstant(types.primitive(kindString), "a"))
        : rows.constants.add(new ScalarConstant(flag, Scalar.logical(true)));
    const no = rows.constants.add(new ScalarConstant(flag, Scalar.logical(false)));
    for (let i: uint32 = 0; i < count; i += 1) {
        parts.append(i < written ? yes : no);
    }
    rows.constants.add(new AggregateConstant(type, rows.pool.run(parts)));
    return validateProgram(
        new Program(
            move(types),
            move(rows),
            new Table<Node, Site>(),
            createList<Lines>(),
            new EntryPoints(null, noDriver),
        ),
    );
}
