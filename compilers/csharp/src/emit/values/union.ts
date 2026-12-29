import { rowAt, rowCount } from "@platform/list";
import { armTag, tagged } from "../../layout/union.js";
import { Aggregate, ArmTest, Child, DefaultValue, Widening } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast, TypeTest } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, value: uint32): uint32 {
    let result = new ArmTest(new Child(value));
    for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
        result.tags.push(armTag(source.program, rowAt(node.types, i)));
    }
    return frame.add(move(result));
}

export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    const original = source.body.expression(node.value.expression).type;
    const type = frame.type;
    if (tagged(source.program, original)) {
        let result = new Widening(new Child(value), type);
        for (let i: uint32 = 0; i < source.program.types.memberCount(original); i += 1) {
            result.tags.push(armTag(source.program, source.program.types.member(original, i)));
        }
        return frame.add(move(result));
    }
    const index = armTag(source.program, original);
    if (index === 0) {
        return frame.add(new DefaultValue());
    }
    let aggregate = new Aggregate(type);
    aggregate.armIndex = index;
    aggregate.items.push(new Child(value));
    return frame.add(move(aggregate));
}
