import { Id } from "../base/identity/id.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { BodyRows } from "../core/bodies/body.js";
import type { Verified } from "../core/bodies/verified.js";
import { ArrayBuild, ArrayFill, Begin, Complete, Widen } from "../core/operations/build.js";
import { Call, externalOfTarget } from "../core/operations/call.js";
import { Arithmetic, Bound, Compare, Convert, Not, Unary } from "../core/operations/compute.js";
import { BreakExit, Choose, ContinueExit, Leave, Loop, ReturnExit, Scope } from "../core/operations/control.js";
import type { Operation, OperationId } from "../core/operations/operation.js";
import { Unpack } from "../core/operations/parts.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../core/operations/transfer.js";
import type { Block } from "../core/storage/block.js";
import type { Slot } from "../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { replaceRow, rowAt } from "../platform/list.js";
import type { KernelLaunch } from "../program/rows/kernels.js";
import { opComplement, opNegate } from "../syntax/tokens/operators.js";
import type { Profile } from "./profile.js";
import { Faults } from "./faults.js";
import { arithmetic, bits, narrow, relation } from "./numbers.js";
import { Expression, Location, Restriction, Tree } from "./tree.js";
import type { Types } from "./types.js";
import { arm, Values } from "./values.js";

export class Routine {
    readonly profile: borrow<Profile, profile>;
    readonly instance: uint32;
    readonly code: borrow<Verified, code>;
    readonly launch: borrow<KernelLaunch, launch>;
    readonly answers: borrow<Uint32Vector, answers>;
    tree: Tree;
    children: Uint32Vector;
    links: Uint32Vector;
    loops: Uint32Vector;
    constructor(instance: uint32, code: Verified, launch: KernelLaunch, answers: Uint32Vector, profile: Profile) {
        this.profile = profile;
        const budget = profile.budget;
        this.instance = instance;
        this.code = code;
        this.launch = launch;
        this.answers = answers;
        this.tree = new Tree(budget);
        this.children = new Uint32Vector(budget);
        this.links = new Uint32Vector(budget);
        this.loops = new Uint32Vector(budget);
    }

    lower(this: mut<Routine>, types: mut<Types>, faults: mut<Faults>): boolean {
        const body = this.code.body;
        const rows: borrow<BodyRows> = body.rows;
        let values = new Values(types.program, rows);
        let parameters = "";
        for (let i: uint32 = 0; i < body.inputs.count + body.captures.count; i += 1) {
            const slot = i < body.inputs.count ? rows.pool.at(body.inputs, i) : rows.pool.at(body.captures, i - body.inputs.count);
            const name = types.register(rows.slots.at(slot).type);
            if (name === null) return false;
            parameters += (i === 0 ? "" : ", ") + `a${slot.position}: ${name}`;
        }
        const result = body.result;
        const output = result === null ? "" : types.register(result.type);
        if (output === null) return false;
        const suffix = output === "" ? "" : " -> " + output;
        this.tree.line(null, `fn device${this.instance}(${parameters})${suffix} {`);
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
            const slot = rows.slots.at(new Id<Slot>(i));
            const name = types.register(slot.type);
            if (name === null || name === "" || (name === "f32" && !this.profile.exactFloat)) return false;
            this.tree.line(null, `var v${i}: ${name};`);
        }
        for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
            const index = rows.pool.at(body.inputs, i).position;
            this.tree.line(null, `v${index} = a${index};`);
        }
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            const index = rows.pool.at(body.captures, i).position;
            this.tree.line(null, `v${index} = a${index};`);
        }
        if (!this.block(body.root, values, types, faults)) return false;
        this.tree.line(null, "}");
        return this.tree.failure === null;
    }

    private block(this: mut<Routine>, block: Block, values: mut<Values>, types: Types, faults: mut<Faults>): boolean {
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = values.rows.operation(block, i);
            if (!this.code.reached(id)) continue;
            const row = values.rows.operations.at(id);
            const at = new Location(this.instance, id.position, row.origin);
            if (!this.operation(id, at, values, types, faults)) {
                if (this.tree.failure === null) this.tree.failure = new Restriction(at, "No faithful WGSL operation", "Use a supported operation or provider");
                return false;
            }
            if (this.tree.failure !== null) return false;
        }
        return true;
    }

    private operation(this: mut<Routine>, id: OperationId, at: Location, values: mut<Values>, types: Types, faults: mut<Faults>): boolean {
        const op = values.rows.operations.at(id).operation;
        if (is<Scope>(op)) return this.block(op.body, values, types, faults);
        if (is<Choose>(op)) {
            const test = rowAt(types.program.kernels.devices, this.instance).checks.choice(id);
            if (test !== null) {
                const answer = this.launch.plan.answer(this.answers, test.name);
                if (answer === null) return false;
                return this.block(answer === test.positive ? op.yes : op.no, values, types, faults);
            }
            const condition = values.operand(op.test);
            if (condition === null) return false;
            this.tree.line(at, `if (${condition}) {`);
            if (!this.block(op.yes, values, types, faults)) return false;
            this.tree.line(at, "} else {");
            if (!this.block(op.no, values, types, faults)) return false;
            this.tree.line(at, "}");
            return true;
        }
        if (is<Loop>(op)) {
            this.loops.append(op.mark.position);
            this.tree.line(at, "loop {");
            if (!this.block(op.body, values, types, faults)) return false;
            this.tree.line(at, "continuing {");
            if (!this.block(op.step, values, types, faults)) return false;
            this.tree.line(at, "} }");
            this.loops.truncate(this.loops.count() - 1);
            return true;
        }
        if (is<Leave>(op)) {
            const exit = op.exit;
            if (is<ReturnExit>(exit)) {
                const value = exit.value;
                this.tree.line(at, value === null ? "return;" : `return v${value.position};`);
            } else if (is<BreakExit>(exit) || is<ContinueExit>(exit)) {
                if (this.loops.count() === 0 || this.loops.at(this.loops.count() - 1) !== exit.loop.position) return false;
                this.tree.line(at, is<BreakExit>(exit) ? "break;" : "continue;");
            } else return false;
            return true;
        }
        if (is<Call>(op)) return this.call(id, at, op, values, faults);
        if (is<Arithmetic>(op) || is<Bound>(op) || is<Compare>(op) || is<Not>(op) || is<Unary>(op) || is<Convert>(op)) {
            return this.compute(at, op, values, types, faults);
        }
        return this.transfer(at, op, values, types);
    }

    private transfer(this: mut<Routine>, at: Location, op: Operation, values: mut<Values>, types: Types): boolean {
        if (is<Complete>(op) || is<Unpin>(op)) return true;
        if (is<Write>(op) || is<Copy>(op) || is<Move>(op) || is<Borrow>(op) || is<Pin>(op)) {
            const address = values.place(op.place);
            if (address === null) return false;
            if (is<Borrow>(op) || is<Pin>(op)) {
                if (address.valid !== "") return false;
                replaceRow(values.loans, op.result.position, address);
                return true;
            }
            if (address.valid !== "") this.tree.line(at, `if (${address.valid}) {`);
            if (is<Write>(op)) {
                const value = values.taken(op.value);
                if (value === null) return false;
                this.tree.line(at, `${address.text} = ${value};`);
            } else {
                const type = types.name(values.rows.slots.at(op.result).type);
                if (type === null) return false;
                this.tree.assign(at, `v${op.result.position}`, new Expression(type, address.text));
                if (address.valid !== "") this.tree.line(at, `} else { v${op.result.position} = ${type}();`);
            }
            if (address.valid !== "") this.tree.line(at, "}");
            return true;
        }
        if (is<Unpack>(op)) {
            for (let i: uint32 = 0; i < op.parts.count; i += 1) {
                const slot = values.rows.pool.at(op.parts, i);
                this.tree.line(at, `v${slot.position} = v${op.value.position}.f${i};`);
            }
            return true;
        }
        if (is<Widen>(op)) {
            const index = arm(types.program, op.to, op.from);
            const value = values.taken(op.value);
            if (index === null || value === null) return false;
            this.tree.line(at, `v${op.result.position}.tag = ${index}u; v${op.result.position}.f${index} = ${value};`);
            return true;
        }
        if (!is<Begin>(op) && !is<ArrayBuild>(op) && !is<ArrayFill>(op)) return false;
        const name = types.name(op.type);
        if (name === null) return false;
        let args = "";
        if (is<ArrayBuild>(op)) {
            for (let i: uint32 = 0; i < op.elements.count; i += 1) {
                const value = values.taken(values.rows.taken.at(values.rows.pool.at(op.elements, i)));
                if (value === null) return false;
                args += (i === 0 ? "" : ", ") + value;
            }
        }
        this.tree.assign(at, `v${op.result.position}`, new Expression(name, `${name}(${args})`));
        return true;
    }

    private compute(this: mut<Routine>, at: Location, op: Arithmetic | Bound | Compare | Unary | Convert | Not,
        values: Values, types: Types, faults: mut<Faults>): boolean {
        if (is<Bound>(op)) {
            const index = values.operand(op.index);
            const length = values.operand(op.length);
            if (index === null || length === null) return false;
            this.tree.line(at, `let ok${at.operation} = ${index} < ${length};`);
            this.tree.line(at, `if (!ok${at.operation}) {`);
            faults.note(this.tree, at, "bounds");
            this.tree.line(at, "}");
            return true;
        }
        const type = values.rows.slots.at(op.result).type;
        const kind = types.program.types.kind(type);
        const name = types.name(type);
        if (name === null) return false;
        const target = `v${op.result.position}`;
        if (is<Not>(op) || is<Unary>(op) || is<Convert>(op)) {
            const value = values.operand(op.operand);
            if (value === null) return false;
            let expression = "!" + value;
            if (is<Convert>(op)) {
                if (op.fails) return false;
                expression = narrow(name, bits(kind), `${name}(${value})`);
            } else if (is<Unary>(op)) {
                if (op.fails) return false;
                const sign = op.operator.same(opComplement) ? "~" : op.operator.same(opNegate) ? "-" : "";
                expression = narrow(name, bits(kind), sign + value);
            }
            this.tree.assign(at, target, new Expression(name, expression));
            return true;
        }
        const a = values.operand(op.left);
        const b = values.operand(op.right);
        if (a === null || b === null) return false;
        if (is<Compare>(op)) {
            this.tree.assign(at, target, new Expression(name, `(${a} ${relation(op.relation)} ${b})`));
            return true;
        }
        const result = arithmetic(op, kind, a, b);
        if (result === null) return false;
        if (result.invalid !== "") {
            this.tree.line(at, `if (${result.invalid}) {`);
            faults.note(this.tree, at, result.fault);
            this.tree.line(at, `${target} = ${name}(); } else {`);
        }
        this.tree.assign(at, target, new Expression(name, result.value));
        if (result.invalid !== "") this.tree.line(at, "}");
        return true;
    }

    private call(this: mut<Routine>, id: OperationId, at: Location, call: Call, values: Values, faults: mut<Faults>): boolean {
        const device = rowAt(values.program.kernels.devices, this.instance);
        const external = externalOfTarget(call.target);
        const result = call.result;
        const prefix = result === null ? "" : `v${result.position} = `;
        let callee = "";
        let site = false;
        if (external === null) {
            const child = device.calls.lookup(id.position, 0);
            if (child === null) return false;
            this.children.append(child);
            callee = `device${child}`;
        } else {
            const effect = values.program.rows.externals.at(external).rules.effects.device;
            if (effect === null) return false;
            if (effect.role === "fail" || effect.role === "has") {
                const literal = device.checks.literal(id);
                if (literal === null) return false;
                if (effect.role === "fail") faults.note(this.tree, at, literal);
                else {
                    const answer = this.launch.plan.answer(this.answers, literal);
                    if (answer === null) return false;
                    this.tree.line(at, prefix + (answer ? "true;" : "false;"));
                }
                return true;
            }
            site = effect.place;
            this.links.append(external.position);
            const link = this.profile.link(external.position);
            if (link === null) return false;
            callee = link.symbol;
        }
        let args = "";
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const value = values.taken(values.rows.taken.at(values.rows.pool.at(call.inputs, i)));
            if (value === null) return false;
            args += (i === 0 ? "" : ", ") + value;
        }
        if (site) args += (args === "" ? "" : ", ") + `${faults.register(at, "native")}u`;
        this.tree.line(at, `${prefix}${callee}(${args});`);
        return true;
    }
}
