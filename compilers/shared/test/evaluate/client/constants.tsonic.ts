import { Id } from "../../../src/base/identity/id.js";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    ChangedElement,
    type Constant,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "../../../src/core/storage/constant.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { ModuleConstant } from "../../../src/program/rows/boundary.js";
import { Kind, kindAbsence, kindBoolean, kindString } from "../../../src/types/domains/domains.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { Scalar } from "../../../src/types/domains/value.js";
import type { mut, uint32 } from "../../../src/platform/core.js";
import { type Builder, definition, typeAt } from "./builder.tsonic.js";
import { domain } from "./types.tsonic.js";

// Constants. An aggregate takes the parts that were added before it.
export function numberValue(builder: mut<Builder>, name: string, high: uint32, low: uint32): uint32 {
    const type = builder.types.primitive(new Kind(domain(name)));
    return builder.rows.constants.add(
        new ScalarConstant(type, Scalar.number(domain(name), new NumericBits(0, 0, high, low))),
    ).position;
}
export function truthValue(builder: mut<Builder>, value: boolean): uint32 {
    const type = builder.types.primitive(kindBoolean);
    return builder.rows.constants.add(new ScalarConstant(type, Scalar.logical(value))).position;
}
export function textValue(builder: mut<Builder>, value: string): uint32 {
    return builder.rows.constants.add(new TextConstant(builder.types.primitive(kindString), value)).position;
}
export function absentValue(builder: mut<Builder>): uint32 {
    const type = builder.types.primitive(kindAbsence);
    return builder.rows.constants.add(new AbsentConstant(type)).position;
}
export function functionValue(builder: mut<Builder>, type: uint32, instance: uint32): uint32 {
    return builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<InstanceKey>(instance))).position;
}
export function externalValue(builder: mut<Builder>, type: uint32, external: uint32): uint32 {
    return builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<ExternalKey>(external))).position;
}
export function component(builder: mut<Builder>, constant: uint32): void {
    builder.components.append(new Id<Constant>(constant));
}
export function aggregate(builder: mut<Builder>, type: uint32): uint32 {
    const parts = builder.rows.pool.run(builder.components);
    builder.components.clear();
    return builder.rows.constants.add(new AggregateConstant(typeAt(type), parts)).position;
}
// An array of zeros, except for the elements that were changed before it.
export function changed(builder: mut<Builder>, position: uint32, constant: uint32): void {
    builder.changes.append(builder.rows.changes.add(new ChangedElement(position, new Id<Constant>(constant))));
}
export function filled(builder: mut<Builder>, type: uint32): uint32 {
    const run = builder.rows.pool.run(builder.changes);
    builder.changes.clear();
    return builder.rows.constants.add(new FilledConstant(typeAt(type), run)).position;
}
export function moduleConstant(builder: mut<Builder>, name: string, type: uint32, value: uint32): uint32 {
    const position = builder.rows.moduleConstants.count();
    const named = definition(builder, name);
    builder.rows.moduleConstants.append(new ModuleConstant(named, null, typeAt(type), new Id<Constant>(value)));
    return position;
}
