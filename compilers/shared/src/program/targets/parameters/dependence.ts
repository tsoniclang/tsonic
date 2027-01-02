import type { PublishedExpression } from "../control/bodies.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Call } from "../../../core/bodies/expressions.js";
import type { InstanceId, InstanceKey } from "../../../core/storage/key.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { rowAt, rowCount } from "../../../platform/list.js";
import { kindStaticValue } from "../../../types/domains/domains.js";
import type { Program } from "../../rows/program.js";
import { Host, type Invocation, type Target } from "../control/bodies.js";
import type { Use } from "../control/events.js";
import type { Definitions } from "../definitions.js";
import type { Selection } from "../publication/select.js";
import { routineSubject, type Subject } from "./subject.js";

// What the forms of one target need of each body.
export class Needs {
    // By instance and position: the body depends on the native form of this argument.
    private marks: PairIndex;
    // By instance: one if the body cannot be written with its parameters.
    private closed: Uint32Vector;
    // By instance: one if an input cannot be lent through its parameter.
    private hidden: Uint32Vector;

    constructor(count: uint32) {
        this.marks = new PairIndex();
        this.closed = zeros(count);
        this.hidden = zeros(count);
    }

    // True if the mark is new.
    mark(this: mut<Needs>, body: uint32, position: uint32): boolean {
        return this.marks.insert(body, position, 1) === null;
    }
    close(this: mut<Needs>, body: uint32): void {
        this.closed.replace(body, 1);
    }
    hide(this: mut<Needs>, body: uint32): void {
        this.hidden.replace(body, 1);
    }

    marked(body: uint32, position: uint32): boolean {
        return this.marks.lookup(body, position) !== null;
    }
    refuses(body: uint32): boolean {
        return this.closed.at(body) !== 0;
    }
    hides(body: uint32): boolean {
        return this.hidden.at(body) !== 0;
    }
}

// Which parameters each body depends on. The target marks what its own forms need, and the marks go from the callee to its
// callers.
export class Dependence {
    private needs: Needs;
    // By the first application of a routine: one if the type can choose between its bodies, two if a body with parameters
    // asks for that.
    private choices: Uint32Vector;
    // By instance: the first application of the same declaration, whatever functions its body calls.
    private firsts: Uint32Vector;

    constructor(program: Program, selected: Selection, source: Definitions, needs: owned<Needs>) {
        const count = program.instances();
        this.needs = move(needs);
        this.choices = zeros(count);
        this.firsts = zeros(count);
        let heads = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            const declaration = program.generic(new Id<InstanceKey>(i));
            const head = declaration === null ? null : heads.insert(declaration.position, 0, i);
            this.firsts.replace(i, head ?? i);
        }
        this.select(program, selected, source);
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < count; i += 1) {
                const subject = routineSubject(program, selected, new Id<InstanceKey>(i));
                if (subject.count !== 0 && selected.facts.index.body(i)) {
                    moved = this.calls(program, selected, source, subject, i) || moved;
                }
            }
        }
    }

    // hash<K>(key: K): one body for each type, and nothing but the type decides which one.
    private select(this: mut<Dependence>, program: Program, selected: Selection, source: Definitions): void {
        let refused = zeros(program.instances());
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const first = this.first(id).position;
            if (this.needs.hides(i) || !separable(program, selected, source, id)) {
                refused.replace(first, 1);
                this.choices.replace(first, 0);
            } else if (refused.at(first) === 0 && (this.at(id, 0) || this.refused(id))) {
                this.choices.replace(first, 1);
            }
        }
    }

    // A body needs of its argument what the callee needs of it.
    private calls(
        this: mut<Dependence>,
        program: Program,
        selected: Selection,
        source: Definitions,
        subject: Subject,
        number: uint32,
    ): boolean {
        const id = new Id<InstanceKey>(number);
        const body = selected.body(number, new Host());
        let marks = zeros(subject.count);
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const callee = routineSubject(program, selected, target);
            const inner = key.owner;
            const first = this.first(target);
            if (this.chosen(first) && subject.position(program, program.types.argument(key.actuals, 0)) !== null) {
                this.choices.replace(first.position, 2);
                continue;
            }
            for (let j: uint32 = 0; j < callee.count; j += 1) {
                if (!this.at(target, j)) {
                    continue;
                }
                if (j >= callee.offset) {
                    subject.mark(program, program.types.argument(key.actuals, j - callee.offset), marks);
                } else if (inner !== null) {
                    subject.mark(program, program.types.argument(inner, j), marks);
                }
            }
        }
        let moved = false;
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            if (marks.at(i) !== 0 && this.needs.mark(number, i)) {
                moved = true;
            }
        }
        return moved;
    }

    first(id: InstanceId): InstanceId {
        return new Id<InstanceKey>(this.firsts.at(id.position));
    }
    at(id: InstanceId, position: uint32): boolean {
        return this.needs.marked(id.position, position);
    }
    refused(id: InstanceId): boolean {
        return this.needs.refuses(id.position);
    }

    // Whether the body has the same text for every argument.
    none(program: Program, id: InstanceId): boolean {
        const application = program.instance(id).application;
        const owner = application.owner;
        const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
        const count = offset + application.actuals.count;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.at(id, i)) {
                return false;
            }
        }
        return !this.refused(id);
    }

    chosen(first: InstanceId): boolean {
        return this.choices.at(first.position) !== 0;
    }
    asked(first: InstanceId): boolean {
        return this.choices.at(first.position) === 2;
    }
}

// A function of one parameter that only reads values of it and gives an owned value of a closed type.
function separable(program: Program, selected: Selection, source: Definitions, id: InstanceId): boolean {
    const subject = routineSubject(program, selected, id);
    const body = selected.body(id.position, new Host());
    const result = source.result(id);
    if (
        subject.owner !== null ||
        subject.count !== 1 ||
        program.types.kind(subject.actual(program, 0)).same(kindStaticValue) ||
        body.canSuspend ||
        (result !== null && program.types.at(result).open) ||
        !body.signature.result.mode.owned()
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const row = body.binding(rowAt(body.signature.parameters, i));
        const declared = row.declared;
        if (declared === null || !row.mode.read() || subject.position(program, declared) === null) {
            return false;
        }
    }
    return rowCount(body.signature.parameters) !== 0;
}

// The application that a call names directly.
export function instanceTarget(kind: PublishedExpression): InstanceId | null {
    if (!is<Call<Use, Invocation>>(kind)) {
        return null;
    }
    const target: borrow<Target> = kind.target.target;
    return is<Id<InstanceKey>>(target) ? target : null;
}
