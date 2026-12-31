// The model of the language for programs that can be wrong. It says which value nobody has finished, and which place is used without a
// value. It adds what the bodies of `bodies.mjs` use: tests of a union, `switch`, conditions with two parts, and `yield*`. A body
// that waits can be closed there, so each program also runs once for each suspension, up to that place.
import ts from "typescript";
import { Instance, K, Loan, Machine, Running, Scope, Slot, Thrown } from "./model.mjs";

// The body was closed at the suspension that was asked for. Nothing runs after it.
class Cut extends Error {}

const ends = type =>
    type.members.some(
        row =>
            ts.isMethodDeclaration(row) &&
            (ts.getDecorators(row) ?? []).some(mark => mark.expression.getText() === "finish"),
    );
const whole = object => object.fields.size === object.type.members.filter(ts.isPropertyDeclaration).length;
const placeOf = slot => (slot instanceof Loan ? slot.place : slot);

// Whether the value is in one of the arms.
function within(type, value) {
    if (ts.isUnionTypeNode(type)) {
        return type.types.some(row => within(row, value));
    }
    if (ts.isLiteralTypeNode(type)) {
        return value === null;
    }
    return value instanceof Instance && value.type.name.text === type.typeName.text;
}

class Judge extends Machine {
    // `cut` is the suspension at which the body is closed, or 0.
    constructor(text, cut, inlineReady) {
        super(text);
        this.cut = cut;
        this.inlineReady = inlineReady;
        this.paused = 0;
        this.findings = [];
        this.written = null;
        this.tasks = [];
        this.turning = false;
    }

    // A release does not finish anything. The fields of a constructor that has failed end one by one.
    *release(value) {
        if (value instanceof Instance && whole(value)) {
            if (ends(value.type)) {
                this.findings.push(`${value.type.name.text} is lost`);
            } else if ([...value.fields.values()].some(slot => !slot.full)) {
                this.findings.push(`${value.type.name.text} has a hole`);
            }
        }
        yield* super.release(value);
    }

    // A sequence that never starts still owns its inputs.
    *enter(node, outer, inputs, self, built = null) {
        const slot = yield* super.enter(node, outer, inputs, self, built);
        if (node.asteriskToken === undefined) {
            if (slot.value instanceof Running && node.modifiers?.some(row => row.kind === K.AsyncKeyword)) {
                this.tasks.push(slot.value);
            }
            return slot;
        }
        slot.value.waiting = inputs.filter(row => row.owns);
        this.pause(slot.value);
        return slot;
    }

    step(task) {
        task.waiting = undefined;
        task.active = true;
        const item = super.step(task);
        task.active = false;
        if (task.state === "ready") {
            this.pause(task);
        }
        return item;
    }

    // While one body waits, each of the other tasks goes on by one step, in the order in which they were started.
    *await(task) {
        // JavaScript queues a continuation even for a settled task. A native
        // await can consume the result or failure immediately. Pending tasks
        // use the same scheduler and retain their suspension points.
        do {
            if (this.inlineReady && task.state !== "ready") {
                break;
            }
            yield null;
            if (!this.turning) {
                this.turning = true;
                for (const other of [...this.tasks]) {
                    if (other !== task && other.state === "ready" && !other.active) {
                        this.step(other);
                    }
                }
                this.turning = false;
            }
            if (task.state === "ready") {
                this.step(task);
            }
        } while (task.state === "ready");
        if (task.state === "failed") {
            throw new Thrown(task.error);
        }
        return new Slot(task.result.take(), true);
    }

    pause(task) {
        this.paused += 1;
        if (this.paused !== this.cut) {
            return;
        }
        try {
            for (const _ of this.close(task)) {
            }
        } catch (error) {
            if (!(error instanceof Thrown)) {
                throw error;
            }
        }
        throw new Cut();
    }

    *close(task) {
        const { waiting } = task;
        yield* super.close(task);
        if (waiting !== undefined) {
            yield* this.drop(waiting);
        }
    }

    *target(node, scope, held) {
        this.written = node;
        return yield* super.target(node, scope, held);
    }

    *expression(node, scope, held) {
        const written = node === this.written;
        if (written) {
            this.written = null;
        }
        if (ts.isPrefixUnaryExpression(node) && node.operator === K.ExclamationToken) {
            return this.made(!(yield* this.expression(node.operand, scope, held)).value, held);
        }
        if (ts.isCallExpression(node) && node.expression.getText() === "is") {
            return this.made(
                within(node.typeArguments[0], (yield* this.expression(node.arguments[0], scope, held)).value),
                held,
            );
        }
        if (ts.isYieldExpression(node) && node.asteriskToken !== undefined) {
            return yield* this.items(node, scope, held);
        }
        const slot = yield* super.expression(node, scope, held);
        const named = ts.isIdentifier(node) || ts.isPropertyAccessExpression(node);
        if (named && !written && !placeOf(slot).full) {
            this.findings.push(`${node.getText()} has no value`);
        }
        return slot;
    }

    // `yield*`. A loop over values goes to the model.
    *items(node, scope, held) {
        if (!ts.isYieldExpression(node)) {
            return yield* super.items(node, scope);
        }
        const source = yield* this.owner(node.expression, scope, held),
            machine = this;
        yield* this.inside({ slots: [source] }, function* () {
            for (
                let item = yield* machine.advance(source.value);
                item !== null;
                item = yield* machine.advance(source.value)
            ) {
                yield item;
            }
            return null;
        });
        return this.made(null, held);
    }

    *binary(node, scope, held) {
        const kind = node.operatorToken.kind,
            rest = () => this.expression(node.right, scope, held);
        if (
            ![
                K.AmpersandAmpersandToken,
                K.BarBarToken,
                K.QuestionQuestionToken,
                K.AmpersandToken,
                K.GreaterThanGreaterThanToken,
            ].includes(kind)
        ) {
            return yield* super.binary(node, scope, held);
        }
        const left = yield* this.expression(node.left, scope, held);
        if (kind === K.AmpersandAmpersandToken) {
            return left.value ? yield* rest() : left;
        }
        if (kind === K.BarBarToken) {
            return left.value ? left : yield* rest();
        }
        if (kind === K.QuestionQuestionToken) {
            return left.value === null ? yield* rest() : left;
        }
        const right = (yield* rest()).value;
        return this.made(kind === K.AmpersandToken ? left.value & right : left.value >> right, held);
    }

    *statement(node, scope) {
        if (!ts.isSwitchStatement(node)) {
            return yield* super.statement(node, scope);
        }
        const { value } = yield* this.expression(node.expression, scope, []);
        const { clauses } = node.caseBlock;
        let at = clauses.findIndex(
            row =>
                ts.isDefaultClause(row) ||
                (row.expression.kind === K.NullKeyword
                    ? value === null
                    : within(row.expression.typeArguments[0], value)),
        );
        if (at < 0) {
            throw new Error("No case fits");
        }
        while (clauses[at].statements.length === 0) {
            at += 1;
        }
        const inner = new Scope(scope);
        return yield* this.inside(inner, () => this.statements(clauses[at].statements, inner));
    }

    library(value, name, inputs) {
        // The end of a list goes to the caller.
        if (name === "pop") {
            return (function* () {
                return value.items.length === 0 ? null : value.items.pop().take();
            })();
        }
        return super.library(value, name, inputs);
    }
}

function once(text, cut, given, inlineReady) {
    const machine = new Judge(text, cut, inlineReady);
    let gives = null;
    try {
        gives = { gives: machine.run("run", given) };
    } catch (error) {
        if (!(error instanceof Cut) && !(error instanceof Thrown)) {
            throw error;
        }
        if (error instanceof Thrown) {
            gives = { throws: error.error.text };
        }
    }
    return { gives, paused: machine.paused, findings: machine.findings };
}

// What `run` gives for each input below `ways`, and the first thing that is wrong, or null.
export function judge(text, ways, { inlineReady = false } = {}) {
    const gives = [];
    let wrong = null;
    for (let way = 0; way < ways; way += 1) {
        const whole = once(text, 0, [way], inlineReady);
        gives.push(whole.gives);
        wrong ??= whole.findings.length === 0 ? null : `${whole.findings[0]} (${way})`;
        for (let cut = 1; cut <= whole.paused && wrong === null; cut += 1) {
            const { findings } = once(text, cut, [way], inlineReady);
            if (findings.length !== 0) {
                wrong = `${findings[0]} (${way}, closed at ${cut})`;
            }
        }
    }
    return { gives, wrong };
}
