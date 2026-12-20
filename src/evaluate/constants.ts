import type { BodyBuilder } from "../check/contexts.js";
import type { Action } from "../check/operations.js";
import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { FloatCodec } from "../platform/ieee.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { calculate, convert, equalNumbers, type NumericFault } from "../types/arithmetic.js";
import { numeric, type Types } from "../types/formation.js";
import type { NumericBits } from "../types/numbers.js";

class ConstantText {
    readonly kind: "Text" = "Text";
    readonly value: string;
    constructor(value: string) { this.value = value; }
}

type Scalar = NumericBits | ConstantText | boolean | "Absence";
type Fact = Scalar | "Dynamic" | "Fault";

function number(value: Scalar): NumericBits {
    if (value === true || value === false || value === "Absence" || value.kind !== "Number") {
        throw new Error("Expected numeric operand");
    }
    return value;
}

function result(value: NumericBits | boolean | NumericFault): Fact {
    if (value === "Overflow" || value === "ZeroDivisor" || value === "ShiftRange" || value === "ConversionRange") return "Fault";
    return value;
}

function equal(types: Types, first: Action, left: Scalar, right: Scalar, codec: mut<FloatCodec>): boolean {
    if (left === "Absence" || right === "Absence" || left === true || left === false || right === true || right === false) {
        return left === right;
    }
    if (left.kind === "Text") return right.kind === "Text" && left.value === right.value;
    const domain = numeric(types.kind(first.type));
    if (domain === null || right.kind !== "Number") throw new Error("Wrong equality operands");
    return equalNumbers(left, right, domain, codec);
}

function decision(builder: BodyBuilder, node: NodeId): Action {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing selected constant input");
    return action;
}

class Frame {
    readonly node: NodeId;
    readonly action: Action;
    readonly enabled: boolean;
    next: uint32;
    first: Fact | null = null;
    last: Fact | null = null;

    constructor(node: NodeId, action: Action, enabled: boolean) {
        this.node = node;
        this.action = action;
        this.enabled = enabled;
        this.next = action.kind === "Convert" || action.kind === "ExplicitCopy" || action.kind === "CheckOverflow" ? 1 : 0;
    }

    input(syntax: Syntax): NodeId | null {
        if (this.action.kind === "LocalRead" || this.action.kind === "LocalCopy") {
            const local = this.action.local;
            return this.next === 0 ? syntax.child(local, syntax.childCount(local) - 1) : null;
        }
        return this.next < syntax.childCount(this.node) ? syntax.child(this.node, this.next) : null;
    }

    take(this: mut<Frame>, value: Fact | null): void {
        if (this.next === 1) this.first = value;
        if (value !== null) this.last = value;
    }

    executeNext(): boolean {
        if (!this.enabled || this.first === "Fault") return false;
        if (this.next === 0) return true;
        switch (this.action.kind) {
            case "AndThen": return this.first === true;
            case "OrElse": return this.first === false;
            case "Coalesce": return this.first === "Absence";
            case "Conditional": return this.first === (this.next === 1);
            default: return true;
        }
    }

    complete(syntax: Syntax, builder: BodyBuilder, types: Types, codec: mut<FloatCodec>): Fact | null {
        const action = this.action;
        if (!this.enabled) return null;
        const left = this.first;
        const right = this.last;
        if (left === "Dynamic" || right === "Dynamic") throw new Error("Dynamic subexpression in constant");
        if (left === "Fault" || right === "Fault") return "Fault";
        switch (action.kind) {
            case "Numeric": return action.bits;
            case "True": return true;
            case "False": return false;
            case "String": return new ConstantText(syntax.stringValue(this.node));
            case "Absence": return "Absence";
            case "LocalRead":
            case "LocalCopy":
            case "Group":
            case "LiteralSign":
            case "ExplicitCopy":
            case "CheckOverflow":
            case "Conditional":
            case "Coalesce":
            case "AndThen":
            case "OrElse": return right;
            case "Not": return left === false;
            case "Equal":
            case "NotEqual": {
                if (left === null || right === null) throw new Error("Missing equality operand");
                const operand = decision(builder, syntax.child(this.node, 0));
                const same = equal(types, operand, left, right, codec);
                return action.kind === "Equal" ? same : !same;
            }
            case "Convert": {
                const source = decision(builder, syntax.child(this.node, 1));
                const domain = numeric(types.kind(source.type));
                if (domain === null || right === null) throw new Error("Missing numeric source");
                return result(convert(number(right), domain, action.target.scalar.domain, action.policy, codec));
            }
            case "Arithmetic": {
                if (left === null || right === null) throw new Error("Missing arithmetic operand");
                const second = this.next === 2 ? number(right) : null;
                return result(calculate(action.operator, action.domain, action.policy, number(left), second, codec));
            }
            default: throw new Error("Nonconstant operation");
        }
    }
}

function eligible(syntax: Syntax, types: Types, action: Action): boolean {
    switch (action.kind) {
        case "LocalRead":
        case "LocalCopy": {
            if (syntax.kind(action.local) !== "Const") return false;
            const kind = types.kind(action.storage);
            return numeric(kind) !== null || kind === "String" || kind === "Boolean" || kind === "Absence";
        }
        case "Numeric":
        case "True":
        case "False":
        case "String":
        case "Absence":
        case "Group":
        case "LiteralSign":
        case "ExplicitCopy":
        case "CheckOverflow":
        case "Conditional":
        case "Coalesce":
        case "AndThen":
        case "OrElse":
        case "Not":
        case "Equal":
        case "NotEqual":
        case "Convert":
        case "Arithmetic": return true;
        default: return false;
    }
}

export class ScalarFacts {
    private index = new PairIndex();
    private values = new List<Fact>();
    private codec = new FloatCodec();

    private remember(this: mut<ScalarFacts>, node: NodeId, fact: Fact | null): void {
        if (fact === null) {
            this.index.insert(node.index(), 1, 0);
            return;
        }
        if (this.index.insert(node.index(), 0, this.values.count()) === null) this.values.append(fact);
    }

    private dynamic(this: mut<ScalarFacts>, stack: mut<List<Frame>>): Fact {
        while (stack.count() > 1) {
            const input = stack.pop();
            const consumer = stack.at(stack.count() - 1).action;
            if (consumer.kind === "LocalRead" || consumer.kind === "LocalCopy") this.remember(input.node, "Dynamic");
        }
        return "Dynamic";
    }

    private read(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, root: NodeId,
        reports: mut<Reports>): Fact | null {
        const stack = new List<Frame>();
        if (!reports.admitWork("constant", 1, syntax.span(root))) return null;
        const initial = decision(builder, root);
        if (!eligible(syntax, types, initial)) return "Dynamic";
        stack.append(new Frame(root, initial, true));
        while (stack.count() !== 0) {
            const frame = stack.at(stack.count() - 1);
            const child = frame.input(syntax);
            if (child !== null) {
                if (!reports.admitWork("constant", 1, syntax.span(child))) return null;
                const enabled = frame.executeNext();
                frame.next += 1;
                const slot = this.index.lookup(child.index(), 0);
                if (slot !== null) {
                    const fact = this.values.at(slot);
                    if (fact === "Dynamic") return this.dynamic(stack);
                    frame.take(enabled ? fact : null);
                    continue;
                }
                if (!enabled && this.index.lookup(child.index(), 1) !== null) continue;
                const action = decision(builder, child);
                if (!eligible(syntax, types, action)) return this.dynamic(stack);
                stack.append(new Frame(child, action, enabled));
                continue;
            }
            const value = frame.complete(syntax, builder, types, this.codec);
            stack.pop();
            if (stack.count() === 0) return value;
            const parent = stack.at(stack.count() - 1);
            if (parent.action.kind === "LocalRead" || parent.action.kind === "LocalCopy") this.remember(frame.node, value);
            parent.take(value);
        }
        throw new Error("Empty scalar request");
    }

    query(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>): Fact | null {
        const prior = this.index.lookup(node.index(), 0);
        if (prior !== null) return this.values.at(prior);
        const value = this.read(syntax, builder, types, node, reports);
        if (value === null) {
            if (!reports.stopped()) throw new Error("Unresolved constant");
            return null;
        }
        this.remember(node, value);
        return value;
    }
}
