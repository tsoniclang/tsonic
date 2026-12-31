import { Id } from "../../../base/identity/id.js";
import {
    type ExpressionKind,
    type ArmValue,
    type ThroughLoan,
    Call,
    Cast,
    Compare,
    Construct,
    Element,
    Field,
    FunctionValue,
    Interpolate,
    Prefix,
    Projection,
    Read,
    SharedField,
    Start,
    TypeTest,
    Wait,
} from "../../../core/bodies/expressions.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { Child, Pause, OpenQuotation, OpenScalar } from "../../../core/bodies/links.js";
import { BindingRef, ExpressionRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { SlotTarget, type Target } from "../../../core/operations/call.js";
import { ListAction, listLen, MachineTarget, SliceAction, ErrorAction } from "../../../core/operations/machine.js";
import type { ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import { InputSlot, CaptureSlot, isLoop, isResult, type SlotId } from "../../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, type uint32 } from "../../../platform/core.js";
import { rowAt, rowCount } from "../../../platform/list.js";
import { kindRecord, kindRefined } from "../../../types/domains/domains.js";
import type { Program } from "../../rows/program.js";

export class Suggestion implements ImplicitlyCopyable {
    readonly stem: string;
    readonly firstSuffix: uint32;
    constructor(stem: string, firstSuffix: uint32) {
        this.stem = stem;
        this.firstSuffix = firstSuffix;
    }
}

function named(name: string | null, role: string): Suggestion {
    return name === null || name === "" ? new Suggestion(role, 1) : new Suggestion(name, 2);
}

function operationName(program: Program, code: Verified, call: Call<Child, Target>): string | null {
    const target = call.target;
    if (is<Id<InstanceKey>>(target)) {
        return program.instance(target).name;
    }
    if (is<Id<ExternalKey>>(target)) {
        return program.external(target).name;
    }
    if (is<SlotTarget>(target)) {
        const receiver = call.receiver ?? (rowCount(call.inputs) === 0 ? null : rowAt(call.inputs, 0));
        if (receiver !== null) {
            const type = rowAt(code.body.structure().expressions, receiver.expression.position).type;
            const layout = program.interfaceLayout(type);
            if (layout !== null && target.position < layout.requirements.count) {
                return program.requirement(program.at(layout.requirements, target.position)).name;
            }
        }
    }
    if (is<MachineTarget>(target)) {
        const op = target.operation;
        if (is<ListAction>(op)) {
            return listLen.same(op.action) ? "length" : "item";
        }
        if (is<SliceAction>(op)) {
            return "slice";
        }
        if (is<ErrorAction>(op)) {
            return "error";
        }
    }
    return null;
}

// A transparent operation preserves the preferred spelling of its operand.
// Only walk toward children. The spellings must never establish value identity.
export function expressionName(program: Program, code: Verified, id: ExpressionRef): Suggestion {
    const tree = code.body.structure();
    let at = id;
    while (true) {
        const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            at.position,
        ).kind;
        if (is<Cast<Child>>(op)) {
            at = op.value.expression;
        } else if (is<Prefix<Child>>(op)) {
            at = op.result.expression;
        } else if (is<Wait<Child, Pause>>(op)) {
            at = op.task.expression;
        } else if (is<Read>(op)) {
            const root = op.root;
            if (is<BindingRef>(root)) {
                return named(rowAt(tree.bindings, root.position).name, "value");
            }
            return named(program.constant(root).name, "constant");
        } else if (is<Projection<Child>>(op)) {
            const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = op.part;
            if (is<SharedField>(part)) {
                return new Suggestion(part.name, 1);
            }
            if (is<Field>(part)) {
                const type = rowAt(tree.expressions, op.base.expression.position).type;
                if (program.types.kind(type).same(kindRecord)) {
                    return new Suggestion(program.types.fieldName(type, part.position), 1);
                }
                const fields = program.rows.fieldsOf(type);
                if (fields !== null && part.position < fields.count) {
                    return new Suggestion(program.field(program.at(fields, part.position)).name, 1);
                }
                return new Suggestion("field", 1);
            }
            if (is<Element<Child>>(part)) {
                return new Suggestion("item", 1);
            }
            at = op.base.expression;
        } else if (is<Call<Child, Target>>(op)) {
            const name = operationName(program, code, op);
            if (name !== null && name !== "") {
                return new Suggestion(name, 1);
            }
            const callee = op.callee;
            if (callee === null) {
                return new Suggestion("result", 1);
            }
            at = callee.expression;
        } else if (is<FunctionValue<Child>>(op)) {
            const target = op.functionId;
            if (is<Id<InstanceKey>>(target)) {
                return new Suggestion(program.instance(target).name, 1);
            }
            if (is<Id<ExternalKey>>(target)) {
                return new Suggestion(program.external(target).name, 1);
            }
            return new Suggestion("callback", 1);
        } else if (is<TypeTest<Child>>(op) || is<Compare<Child>>(op)) {
            return new Suggestion("condition", 1);
        } else if (is<Interpolate<Child>>(op)) {
            return new Suggestion("text", 1);
        } else if (is<Start<Child>>(op)) {
            return new Suggestion("task", 1);
        } else if (is<Construct<Child>>(op)) {
            return new Suggestion("instance", 1);
        } else {
            return new Suggestion("value", 1);
        }
    }
}

export function bindingName(
    program: Program,
    code: Verified,
    makers: Fillers,
    slot: SlotId,
    identity: BodyId,
): Suggestion {
    const home = code.body.slot(slot);
    if (isLoop(home)) {
        return new Suggestion("index", 1);
    }
    if (isResult(home)) {
        return new Suggestion("result", 1);
    }
    if (is<InputSlot>(home.role)) {
        if (is<Id<InstanceKey>>(identity)) {
            const owner = program.instance(identity).application.owner;
            if (owner !== null && program.types.kind(owner).same(kindRefined)) {
                return new Suggestion("value", 1);
            }
        }
        return new Suggestion("input", 1);
    }
    if (is<CaptureSlot>(home.role)) {
        return new Suggestion("capture", 1);
    }
    const maker = makers.source(slot);
    if (maker !== null) {
        const source = code.body.structure().link(maker).point.node;
        if (is<ExpressionRef>(source)) {
            return expressionName(program, code, source);
        }
    }
    return new Suggestion("value", 1);
}
