import { opPower } from "../syntax/tokens/operators.js";
import { filled } from "../core/bodies/fillers.js";
import { kindFloat64, kindBFloat16, kindString, kindUnion } from "../types/domains/domains.js";
import type { Program } from "../program/rows/program.js";
import { BodyList } from "../program/rows/body-list.js";
import { type Constant, ScalarConstant } from "../core/storage/constant.js";
import type { Operand } from "../core/storage/place.js";
import type { Body } from "../core/bodies/body.js";
import { concat, decimal } from "./tree.js";
import { Id } from "../base/identity/id.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import type { BodyRows } from "../core/bodies/body.js";
import type { Verified } from "../core/bodies/verified.js";
import { ArrayBuild, ArrayFill, Begin, ClosureBuild, Complete, Widen } from "../core/operations/build.js";
import { Call, externalOfTarget, ValueTarget } from "../core/operations/call.js";
import { Arithmetic, Bound, Compare, Convert, Test, Not, Unary } from "../core/operations/compute.js";
import { BreakExit, Choose, ContinueExit, Leave, Loop, ReturnExit, Scope } from "../core/operations/control.js";
import type { Operation, OperationId } from "../core/operations/operation.js";
import { Unpack } from "../core/operations/parts.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../core/operations/transfer.js";
import type { Block } from "../core/storage/block.js";
import { InputSlot, type Slot } from "../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "../platform/list.js";
import type { KernelLaunch } from "../program/rows/kernels.js";
import { mutablePassing, ownedPassing, type TypeId } from "../types/rows/type-rows.js";
import type { Profile } from "./profile.js";
import { Faults } from "./faults.js";
import { arithmetic, type Calculation, conversion, power, unary, relation } from "./numbers.js";
import { Expression, FunctionHead, Invocation, Let, Local, Location, Restriction, Statement, Tree } from "./tree.js";
import type { Types } from "./types.js";
import { Address, arm, Values } from "./values.js";

export class Routine {
    readonly profile: borrow<Profile, profile>;
    readonly instance: uint32;
    readonly launch: borrow<KernelLaunch, launch>;
    readonly answers: borrow<Uint32Vector, answers>;
    tree: Tree;
    children: Uint32Vector;
    links: Uint32Vector;
    loops: Uint32Vector;
    childSites: List<Location>;
    linkSites: List<Location>;
    constructor(instance: uint32, launch: KernelLaunch, answers: Uint32Vector, profile: Profile) {
        this.profile = profile;
        const budget = profile.budget;
        this.instance = instance;

        this.launch = launch;
        this.answers = answers;
        this.tree = new Tree(budget);
        this.children = new Uint32Vector(budget);
        this.links = new Uint32Vector(budget);
        this.loops = new Uint32Vector(budget);
        this.childSites = createList<Location>();
        this.linkSites = createList<Location>();
    }

    lower(this: mut<Routine>, code: Verified, types: mut<Types>, faults: mut<Faults>, program: Program): boolean {
        const body: borrow<Body> = code.body;
        const rows: borrow<BodyRows> = body.rows;

        let locals = zeros(rows.slots.count());
        if (!this.locals(code, body.root, program, locals)) return false;
        let parameters = "";
        for (let i: uint32 = 0; i < body.inputs.count + body.captures.count; i += 1) {
            const slot = i < body.inputs.count ? rows.pool.at(body.inputs, i) : rows.pool.at(body.captures, i - body.inputs.count);
            locals.replace(slot.position, 1);
            const indirect = rows.slots.at(slot).content.same(mutablePassing);
            if (indirect && (i >= body.inputs.count || this.instance === this.launch.entry)) return false;
            const name = types.slot(this.instance, slot, rows.slots.at(slot).type, program);
            if (name === null) return false;
            const type = indirect ? concat("ptr<function, ", concat(name, ">")) : name;
            parameters = concat(parameters, concat(i === 0 ? "" : ", ", concat("a", concat(decimal(slot.position), concat(": ", type)))));
        }
        const result = body.result;
        if (result !== null && !result.content.same(ownedPassing)) return false;
        const output = result === null ? "" : types.register(result.type);
        if (output === null) return false;
        this.tree.add(new Statement(null, new FunctionHead(concat("device", decimal(this.instance)), parameters, output)));
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
            if (locals.at(i) === 0) continue;
            const slot = rows.slots.at(new Id<Slot>(i));
            if (program.types.kind(slot.type).same(kindString)) continue;
            if (is<InputSlot>(slot.role) && slot.content.same(mutablePassing)) continue;
            const name = types.slot(this.instance, new Id<Slot>(i), slot.type, program);
            if (name === null || name === "") return false;
            this.tree.add(new Statement(null, new Local(concat("v", decimal(i)), name)));
        }
        for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
            const input = rows.pool.at(body.inputs, i);
            if (rows.slots.at(input).content.same(mutablePassing)) continue;
            const index = input.position;
            this.tree.line(null, concat(concat(concat(concat("v", decimal(index)), " = a"), decimal(index)), ";"));
        }
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            const index = rows.pool.at(body.captures, i).position;
            this.tree.line(null, concat(concat(concat(concat("v", decimal(index)), " = a"), decimal(index)), ";"));
        }
        this.tree.line(null, "var jump:u32; var resumeLoop:bool;");
        return this.statements(code, types, faults);
    }

    private locals(this: mut<Routine>, code: Verified, block: Block, program: Program, locals: mut<Uint32Vector>): boolean {
        const rows: borrow<BodyRows> = code.body.rows;
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = rows.operation(block, i);
            if (!code.reached(id)) continue;
            const op = rows.operations.at(id).operation;
            const result = filled(rows, op);
            if (result !== null) {
                const kind = program.types.kind(rows.slots.at(result).type);
                if (kind.same(kindFloat64) || kind.same(kindBFloat16)) {
                    const at = new Location(this.instance, id.position, rows.operations.at(id).origin);
                    const reason = kind.same(kindFloat64) ? "WGSL has no float64" : "WGSL has no bfloat16 arithmetic";
                    this.tree.failure = new Restriction(at, reason, "Guard the operation or choose another provider");
                    return false;
                }
                locals.replace(result.position, 1);
            }
            if (is<Unpack>(op)) {
                for (let j: uint32 = 0; j < op.parts.count; j += 1) locals.replace(rows.pool.at(op.parts, j).position, 1);
            } else if (is<Choose>(op)) {
                const test = rowAt(program.kernels.devices, this.instance).checks.choice(id);
                if (test === null) {
                    if (!this.locals(code, op.yes, program, locals) || !this.locals(code, op.no, program, locals)) return false;
                } else {
                    const answer = this.launch.plan.answer(this.answers, test.name);
                    if (answer === null || !this.locals(code, answer === test.positive ? op.yes : op.no, program, locals)) return false;
                }
            } else if (is<Loop>(op)) {
                if (!this.locals(code, op.body, program, locals) || !this.locals(code, op.step, program, locals)) return false;
            } else if (is<Scope>(op) && !this.locals(code, op.body, program, locals)) return false;
        }
        return true;
    }

    private statements(this: mut<Routine>, code: Verified, types: Types, faults: mut<Faults>): boolean {
        let values = new Values(types.program, code, types);
        if (!this.block(code.body.root, values, types, faults)) return false;
        this.tree.line(null, "}");
        return this.tree.failure === null;
    }

    private block(this: mut<Routine>, block: Block, values: mut<Values>, types: Types, faults: mut<Faults>): boolean {
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = values.rows.operation(block, i);
            if (!values.code.reached(id)) continue;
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
        // Part 25 admits strings only as checked metadata. The consuming call reads checks.literal.
        const result = filled(values.rows, op);
        if (result !== null && types.program.types.kind(values.rows.slots.at(result).type).same(kindString)
            && (is<Write>(op) || is<Copy>(op) || is<Move>(op) || is<Borrow>(op))) return true;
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
            this.tree.line(at, concat(concat("if (", condition), ") {"));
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
            const depth = this.loops.count();
            this.loops.truncate(depth - 1);
            if (depth > 1) {
                const parent = decimal(this.loops.at(depth - 2) + 1);
                this.tree.line(at, "if (jump != 0u) {");
                this.tree.line(at, concat("if (jump != ", concat(parent, "u) { break; }")));
                this.tree.line(at, "jump = 0u; if (resumeLoop) { continue; } break; }");
            }
            return true;
        }
        if (is<Leave>(op)) return this.leave(at, op);
        if (is<Test>(op)) return this.test(at, op, values, types);
        if (is<Call>(op)) return this.call(id, at, op, values, faults);
        if (is<Arithmetic>(op) || is<Bound>(op) || is<Compare>(op) || is<Not>(op) || is<Unary>(op) || is<Convert>(op)) {
            return this.compute(at, op, values, types, faults);
        }
        return this.transfer(at, op, values, types);
    }

    private leave(this: mut<Routine>, at: Location, op: Leave): boolean {
        const exit = op.exit;
        if (is<ReturnExit>(exit)) {
            const value = exit.value;
            this.tree.line(at, value === null ? "return;" : concat(concat("return v", decimal(value.position)), ";"));
        } else if (is<BreakExit>(exit) || is<ContinueExit>(exit)) {
            const loop = is<BreakExit>(exit) ? exit.loop.position : exit.loop.position;
            if (this.loops.count() === 0) return false;
            if (this.loops.at(this.loops.count() - 1) === loop) {
                this.tree.line(at, is<BreakExit>(exit) ? "break;" : "continue;");
            } else {
                this.tree.line(at, concat("jump = ", concat(decimal(loop + 1), "u;")));
                this.tree.line(at, is<BreakExit>(exit) ? "resumeLoop = false; break;" : "resumeLoop = true; break;");
            }
        } else return false;
        return true;
    }

    private test(this: mut<Routine>, at: Location, op: Test, values: Values, types: Types): boolean {
        const place = values.place(op.place);
        if (place === null || place.valid !== "" || op.shape !== null) return false;
        const type = values.rows.places.at(op.place).type;
        let predicate = "false";
        for (let i: uint32 = 0; i < op.arms.count; i += 1) {
            const selected = values.rows.pool.at(op.arms, i);
            const index = arm(types.program, type, selected);
            if (index === null) return false;
            predicate = concat(predicate, concat(" || ", concat(place.text, concat(".tag == ", concat(decimal(index), "u")))));
        }
        this.tree.assign(at, concat("v", decimal(op.result.position)), new Expression("bool", predicate));
        return true;
    }

    private transfer(this: mut<Routine>, at: Location, op: Operation, values: mut<Values>, types: Types): boolean {
        if (is<ClosureBuild>(op)) {
            const device = rowAt(types.program.kernels.devices, this.instance);
            const fixed = device.functions.lookup(at.operation, 0);
            if (fixed === null) return false;
            let args = "";
            for (let i: uint32 = 0; i < op.captures.count; i += 1) {
                const capture = values.rows.captures.at(values.rows.pool.at(op.captures, i));
                const value = values.taken(capture.value);
                if (value === null) return false;
                args = concat(args, concat(i === 0 ? "" : ", ", value));
            }
            const name = concat("Env", decimal(fixed));
            this.tree.assign(at, concat("v", decimal(op.result.position)), new Expression(name, concat(name, concat("(", concat(args, ")")))));
            return true;
        }
        return this.transferPlace(at, op, values, types);
    }

    private transferPlace(this: mut<Routine>, at: Location, op: Operation, values: mut<Values>, types: Types): boolean {
        if (is<Complete>(op) || is<Unpin>(op)) return true;
        if (is<Write>(op) || is<Copy>(op) || is<Move>(op) || is<Borrow>(op) || is<Pin>(op)) {
            const place = is<Write>(op) ? op.place : is<Copy>(op) ? op.place : is<Move>(op) ? op.place :
                is<Borrow>(op) ? op.place : is<Pin>(op) ? op.place : null;
            if (place === null) return false;
            const address = values.place(place);
            if (address === null) return false;
            if (is<Borrow>(op) || is<Pin>(op)) {
                const slot = is<Borrow>(op) ? op.result : is<Pin>(op) ? op.result : null;
                if (slot === null) return false;
                const parent = values.after(place);
                if (address.valid === "") {
                    replaceRow(values.loans, slot.position, address);
                    replaceRow(values.flush, slot.position, parent);
                    return true;
                }
                const local = concat("v", decimal(slot.position));
                const type = types.name(values.rows.slots.at(slot).type);
                if (type === null) return false;
                const guard = concat("if (", concat(address.valid, ") { "));
                this.tree.line(at, concat(local, concat(" = ", concat(type, "();"))));
                this.tree.line(at, concat(guard, concat(local, concat(" = ", concat(address.text, "; }")))));
                const save = concat(address.text, concat(" = ", concat(local, "; ")));
                replaceRow(values.loans, slot.position, new Address(local, ""));
                replaceRow(values.flush, slot.position, concat(guard, concat(save, concat(parent, " }"))));
                return true;
            }
            if (address.valid !== "") this.tree.line(at, concat(concat("if (", address.valid), ") {"));
            if (is<Write>(op)) {
                const value = values.taken(op.value);
                if (value === null) return false;
                this.tree.line(at, concat(concat(concat(address.text, " = "), value), ";"));
                const after = values.after(place);
                if (after !== "") this.tree.line(at, after);
            } else {
                const slot = is<Copy>(op) ? op.result : is<Move>(op) ? op.result : null;
                if (slot === null) return false;
                const type = types.name(values.rows.slots.at(slot).type);
                if (type === null) return false;
                this.tree.assign(at, concat("v", decimal(slot.position)), new Expression(type, address.text));
                if (address.valid !== "") this.tree.line(at, concat(concat(concat(concat("} else { v", decimal(slot.position)), " = "), type), "();"));
            }
            if (address.valid !== "") this.tree.line(at, "}");
            return true;
        }
        return this.build(at, op, values, types);
    }

    private build(this: mut<Routine>, at: Location, op: Operation, values: Values, types: Types): boolean {
        if (is<Unpack>(op)) {
            for (let i: uint32 = 0; i < op.parts.count; i += 1) {
                const slot = values.rows.pool.at(op.parts, i);
                this.tree.line(at, concat(concat(concat(concat(concat(concat("v", decimal(slot.position)), " = v"), decimal(op.value.position)), ".f"), decimal(i)), ";"));
            }
            return true;
        }
        if (is<Widen>(op)) return this.widen(at, op, values, types);
        if (!is<Begin>(op) && !is<ArrayBuild>(op) && !is<ArrayFill>(op)) return false;
        const destination = is<Begin>(op) ? op.result : is<ArrayBuild>(op) ? op.result : is<ArrayFill>(op) ? op.result : null;
        if (destination === null) return false;
        const name = types.name(values.rows.slots.at(destination).type);
        if (name === null) return false;
        let args = "";
        if (is<ArrayBuild>(op)) {
            for (let i: uint32 = 0; i < op.elements.count; i += 1) {
                const value = values.taken(values.rows.taken.at(values.rows.pool.at(op.elements, i)));
                if (value === null) return false;
                args = concat(args, concat((i === 0 ? "" : ", "), value));
            }
        }
        this.tree.assign(at, concat("v", decimal(destination.position)), new Expression(name, concat(concat(concat(name, "("), args), ")")));
        return true;
    }

    private widen(this: mut<Routine>, at: Location, op: Widen, values: Values, types: Types): boolean {
        const value = values.taken(op.value);
        const name = types.name(op.to);
        if (value === null || name === null) return false;
        const target = concat("v", decimal(op.result.position));
        if (op.from.same(op.to)) {
            this.tree.assign(at, target, new Expression(name, value));
            return true;
        }
        const program: borrow<Program> = types.program;
        const tagged = program.types.kind(op.from).same(kindUnion);
        const count: uint32 = tagged ? program.types.alternativeCount(op.from) : 1;
        // Materialize before zeroing the destination. Only the active payload is copied.
        const saved = concat("source", decimal(at.operation));
        this.tree.line(at, concat("let ", concat(saved, concat(" = ", concat(value, ";")))));
        this.tree.assign(at, target, new Expression(name, concat(name, "()")));
        for (let i: uint32 = 0; i < count; i += 1) {
            const type: TypeId = tagged ? program.types.alternative(op.from, i) : op.from;
            const index = arm(program, op.to, type);
            if (index === null) return false;
            if (tagged) this.tree.line(at, concat("if (", concat(saved, concat(".tag == ", concat(decimal(i), "u) {")))));
            const payload = tagged ? concat(saved, concat(".f", decimal(i))) : saved;
            this.tree.line(at, concat(target, concat(".tag = ", concat(decimal(index), "u;"))));
            const field = concat(target, concat(".f", decimal(index)));
            this.tree.line(at, concat(field, concat(" = ", concat(payload, ";"))));
            if (tagged) this.tree.line(at, "}");
        }
        return true;
    }

    private bound(this: mut<Routine>, at: Location, op: Bound, values: Values, faults: mut<Faults>): boolean {
        const index = values.operand(op.index);
        const length = values.operand(op.length);
        if (index === null || length === null) return false;
        const saved = concat("index", decimal(at.operation));
        this.tree.line(at, concat("let ", concat(saved, concat(" = ", concat(index, ";")))));
        if (!op.fails) {
            this.tree.line(at, concat("let ok", concat(decimal(at.operation), " = true;")));
            return true;
        }
        this.tree.line(at, concat(concat(concat(concat(concat(concat("let ok", decimal(at.operation)), " = "), saved), " < "), length), ";"));
        this.tree.line(at, concat(concat("if (!ok", decimal(at.operation)), ") {"));
        faults.note(this.tree, at, "bounds");
        this.tree.line(at, "}");
        return true;
    }

    // Even literal operands must be runtime values. WGSL would otherwise reject a
    // zero divisor or an overflowing constant before the source check runs.
    private read(this: mut<Routine>, at: Location, values: Values, operand: Operand, prefix: string): string | null {
        const text = values.operand(operand);
        if (text === null) return null;
        let type: TypeId | null = null;
        if (is<Id<Constant>>(operand)) {
            const constant = values.program.rows.constants.at(operand);
            if (!is<ScalarConstant>(constant)) return text;
            type = constant.type;
        } else type = values.rows.places.at(operand).type;
        if (type === null) return null;
        const name = values.types.name(type);
        if (name === null) return null;
        const local = concat(prefix, decimal(at.operation));
        this.tree.add(new Statement(at, new Let(local, new Expression(name, text))));
        return local;
    }

    private compute(this: mut<Routine>, at: Location, op: Arithmetic | Bound | Compare | Unary | Convert | Not,
        values: Values, types: Types, faults: mut<Faults>): boolean {
        if (is<Bound>(op)) return this.bound(at, op, values, faults);
        const slot = is<Arithmetic>(op) ? op.result : is<Compare>(op) ? op.result : is<Unary>(op) ? op.result :
            is<Not>(op) ? op.result : op.result;
        const type = values.rows.slots.at(slot).type;
        const kind = types.program.types.kind(type);
        const name = types.name(type);
        if (name === null) return false;
        const target = concat("v", decimal(slot.position));
        if (is<Not>(op) || is<Unary>(op) || is<Convert>(op)) {
            const source = is<Not>(op) ? op.operand : is<Unary>(op) ? op.operand : is<Convert>(op) ? op.operand : null;
            if (source === null) return false;
            const value = this.read(at, values, source, "operand");
            if (value === null) return false;
            if (is<Not>(op)) {
                this.tree.assign(at, target, new Expression(name, concat("!", value)));
                return true;
            }
            const result = is<Convert>(op) ? conversion(op, kind, value) : unary(op, kind, value);
            return this.calculate(at, target, name, result, faults);
        }
        const a = this.read(at, values, is<Compare>(op) ? op.left : op.left, "lhs");
        const b = this.read(at, values, is<Compare>(op) ? op.right : op.right, "rhs");
        if (a === null || b === null) return false;
        if (is<Compare>(op)) {
            this.tree.assign(at, target, new Expression(name, concat(concat(concat(concat(concat(concat("(", a), " "), relation(op.relation)), " "), b), ")")));
            return true;
        }
        if (op.operator.same(opPower) && name !== "f32" && name !== "f16") {
            const code = power(op, kind, a, b);
            if (code === null) return false;
            this.tree.line(at, code);
            this.tree.line(at, "if (failed) {");
            faults.note(this.tree, at, "overflow");
            this.tree.line(at, concat(target, concat(" = ", concat(name, "(); } else {"))));
            this.tree.line(at, concat(target, " = acc; } }"));
            return true;
        }
        return this.calculate(at, target, name, arithmetic(op, kind, a, b), faults);
    }

    private calculate(this: mut<Routine>, at: Location, target: string, name: string,
        result: Calculation | null, faults: mut<Faults>): boolean {
        if (result === null) return false;
        if (result.invalid !== "") {
            this.tree.line(at, concat(concat("if (", result.invalid), ") {"));
            faults.note(this.tree, at, result.fault);
            this.tree.line(at, concat(concat(concat(target, " = "), name), "(); } else {"));
        }
        this.tree.assign(at, target, new Expression(name, result.value));
        if (result.invalid !== "") this.tree.line(at, "}");
        return true;
    }

    private call(this: mut<Routine>, id: OperationId, at: Location, call: Call, values: Values, faults: mut<Faults>): boolean {
        const device = rowAt(values.program.kernels.devices, this.instance);
        const external = externalOfTarget(call.target);
        const result = call.result;
        const target = result === null ? "" : concat("v", decimal(result.position));
        let callee = "";
        let site = false;
        if (external === null) {
            const child = device.calls.lookup(id.position, 0);
            if (child === null) return false;
            this.children.append(child);
            appendRow(this.childSites, at);
            callee = concat("device", decimal(child));
        } else {
            const effect = values.program.rows.externals.at(external).rules.effects.device;
            if (effect === null) return false;
            const role = effect.role ?? "";
            if (role === "fail" || role === "has") {
                const literal = device.checks.literal(id);
                if (literal === null) return false;
                if (role === "fail") faults.literal(this.tree, at, literal);
                else {
                    const answer = this.launch.plan.answer(this.answers, literal);
                    if (answer === null) return false;
                    if (target !== "") this.tree.assign(at, target, new Expression("bool", answer ? "true" : "false"));
                }
                return true;
            }
            site = effect.place;
            const key = this.profile.resolve(this.instance, id.position, external.position);
            if (key === null) {
                this.tree.failure = new Restriction(at, "Missing or ambiguous shader link", "Provide one matching device definition");
                return false;
            }
            if (key < rowCount(this.profile.links)) {
                if (role === "shared") return false;
                for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
                    if (device.calls.lookup(id.position, i + 1) !== null) return false;
                }
            }
            this.links.append(key);
            appendRow(this.linkSites, at);
            callee = this.profile.definition(key).symbol;
        }
        const args = this.arguments(id, call, values, at);
        if (args === null) return false;
        let actual = args;
        if (site) actual = concat(args, concat(args === "" ? "" : ", ", concat(decimal(faults.register(at, "native")), "u")));
        this.tree.add(new Statement(at, new Invocation(target, callee, actual)));
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const input = values.rows.taken.at(values.rows.pool.at(call.inputs, i));
            if (!is<Id<Slot>>(input) || !values.rows.slots.at(input).content.same(mutablePassing)) continue;
            const save = rowAt(values.flush, input.position);
            if (save !== "") this.tree.line(at, save);
        }
        return true;
    }

    private arguments(this: mut<Routine>, id: OperationId, call: Call, values: Values, at: Location): string | null {
        const device = rowAt(values.program.kernels.devices, this.instance);
        const external = externalOfTarget(call.target);
        let args = "";
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const input = values.rows.taken.at(values.rows.pool.at(call.inputs, i));
            const child = device.calls.lookup(id.position, i + 1);
            if (child !== null) {
                if (device.functions.lookup(id.position, i + 1) === null) return null;
                this.children.append(child);
                appendRow(this.childSites, at);
            }
            const value = values.taken(input);
            if (value === null) return null;
            const mutable = is<Id<Slot>>(input) && values.rows.slots.at(input).content.same(mutablePassing);
            args = concat(args, concat(i === 0 ? "" : ", ", mutable ? concat("&", value) : value));
        }
        const target = call.target;
        if (external === null && is<ValueTarget>(target)) {
            const fixed = device.functions.lookup(id.position, 0);
            if (fixed === null) return null;
            const fn = rowAt(values.program.kernels.functions, fixed);
            const bodies = new BodyList(values.program);
            const count = bodies.code(values.program, fn.body).body.captures.count;
            for (let i: uint32 = 0; i < count; i += 1) {
                const env = values.taken(target.callee);
                if (env === null) return null;
                args = concat(args, concat(args === "" ? "" : ", ", concat(env, concat(".f", decimal(i)))));
            }
        }
        return args;
    }
}
