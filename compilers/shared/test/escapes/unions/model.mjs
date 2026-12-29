// What a program does by the rules of the language: `docs/language/RESOURCES.md`, and part 8 of the low-level design. It walks over the
// source as it is written and shares nothing with the compiler, so it also finds a mistake that all forms of a program have in
// common. It knows the part of the language that the programs of this folder use, and throws for everything else. It does not
// check anything: the program has to be a right one.
import ts from "typescript";
import { releaseOrder } from "../../support/owners.mjs";

export const K = ts.SyntaxKind;

// A place that can have a value. `owns` is false for what is only lent.
export class Slot {
    constructor(value, owns, full = true) {
        this.value = value;
        this.owns = owns;
        this.full = full;
    }
    take() {
        this.full = false;
        return this.value;
    }
}

// The place of somebody else. A write goes there.
export class Loan {
    constructor(place) {
        this.place = place instanceof Loan ? place.place : place;
        this.owns = false;
        this.full = true;
    }
    get value() {
        return this.place.value;
    }
    take() {
        return this.value;
    }
}

export class Instance {
    constructor(type) {
        this.type = type;
        this.fields = new Map();
    }
}
class Word {
    constructor(number) {
        this.number = number;
    }
}
export class List {
    constructor(items) {
        this.items = items;
    }
}
class Parts {
    constructor(fields) {
        this.fields = fields;
    }
}
class Closure {
    constructor(node, scope, taken) {
        this.node = node;
        this.scope = scope;
        this.taken = taken;
    }
}
class Failure {
    constructor(text) {
        this.text = text;
    }
}
// A task or a sequence. `state` is "ready", "ended" or "failed".
export class Running {
    constructor(steps) {
        this.steps = steps;
        this.state = "ready";
        this.result = null;
        this.error = null;
    }
}

// An error on its way. `lost` are the results that nobody gets any more. `closing` says that the body ends, so no handler gets it.
export class Thrown {
    constructor(error, closing = false, lost = []) {
        this.error = error;
        this.closing = closing;
        this.lost = lost;
    }
}
const waits = Symbol("suspension");

export class Scope {
    constructor(outer) {
        this.outer = outer;
        this.names = new Map();
        this.slots = [];
    }
    find(name) {
        return this.names.get(name) ?? this.outer?.find(name) ?? null;
    }
    lend(name, slot) {
        this.names.set(name, slot);
    }
    own(name, slot) {
        this.names.set(name, slot);
        this.slots.push(slot);
    }
}

const isOwned = type => type !== undefined && ts.isTypeReferenceNode(type) && type.typeName.getText() === "owned";
const lends = type =>
    type !== undefined && ts.isTypeReferenceNode(type) && ["borrow", "mut"].includes(type.typeName.getText());
const marked = (node, kind) => node.modifiers?.some(row => row.kind === kind) ?? false;
const decorated = (node, name) => (ts.getDecorators(node) ?? []).some(row => row.expression.getText() === name);

export class Machine {
    constructor(text) {
        this.file = ts.createSourceFile("program.ts", text, ts.ScriptTarget.Latest, true);
        this.root = new Scope(null);
        this.rounds = 0;
        this.events = [];
        this.classes = new Map();
        for (const row of this.file.statements) {
            if (ts.isFunctionDeclaration(row)) {
                this.root.lend(row.name.text, new Slot(new Closure(row, this.root, []), false));
            } else if (ts.isClassDeclaration(row)) {
                this.classes.set(row.name.text, row);
            } else if (ts.isImportDeclaration(row) && row.getText() === 'import { started } from "./boundary";') {
                this.started = true;
            } else if (
                ts.isImportDeclaration(row) &&
                (row.moduleSpecifier.text.startsWith("lang:") || row.moduleSpecifier.text === "./boundary")
            ) {
                continue;
            } else if (!ts.isTypeAliasDeclaration(row)) {
                this.unknown(row);
            }
        }
    }

    unknown(node) {
        throw new Error(`The model does not know ${K[node.kind]}: ${node.getText(this.file)}`);
    }

    // Every step runs, also after one that has failed. The last error goes on.
    *all(steps) {
        let failed = null;
        for (const step of steps) {
            try {
                yield* step();
            } catch (error) {
                if (!(error instanceof Thrown)) {
                    throw error;
                }
                failed = error;
            }
        }
        if (failed !== null) {
            throw new Thrown(failed.error);
        }
    }

    *empty(slot) {
        if (slot.owns && slot.full) {
            yield* this.release(slot.take());
        }
    }
    *drop(slots) {
        yield* this.all(releaseOrder([...slots]).map(slot => () => this.empty(slot)));
    }

    *release(value) {
        if (
            value instanceof Instance &&
            value.fields.size < value.type.members.filter(ts.isPropertyDeclaration).length
        ) {
            // Its constructor has failed before the last field. The fields end in the reverse order in which they came.
            yield* this.drop(value.fields.values());
        } else if (value instanceof Instance) {
            const hook = value.type.members.find(row => ts.isMethodDeclaration(row) && decorated(row, "drop"));
            yield* this.all([
                () => (hook === undefined ? this.nothing() : this.enter(hook, this.root, [], new Slot(value, false))),
                () => this.drop(this.declared(value)),
            ]);
        } else if (value instanceof List) {
            yield* this.drop(value.items.splice(0));
        } else if (value instanceof Fields) {
            yield* this.drop(this.declared(value.object));
        } else if (value instanceof Parts) {
            yield* this.drop(value.fields.values());
        } else if (value instanceof Closure) {
            yield* this.drop(value.taken);
        } else if (value instanceof Running) {
            yield* this.close(value);
        }
    }

    *nothing() {}

    // The fields in the order of their declaration.
    declared(object) {
        return object.type.members
            .filter(ts.isPropertyDeclaration)
            .map(row => object.fields.get(row.name.text))
            .filter(slot => slot !== undefined);
    }

    // The statements of a scope, and then what it owns. A release that fails takes the place of the way out.
    *inside(scope, run) {
        let way;
        try {
            way = yield* run();
        } catch (error) {
            if (!(error instanceof Thrown)) {
                throw error;
            }
            way = error;
        }
        try {
            yield* this.drop(scope.slots);
        } catch (error) {
            if (!(error instanceof Thrown)) {
                throw error;
            }
            if (way instanceof Thrown) {
                throw new Thrown(error.error, way.closing, way.lost);
            }
            throw new Thrown(error.error, false, way?.slot === undefined ? [] : [way.slot]);
        }
        if (way instanceof Thrown) {
            throw way;
        }
        return way;
    }

    *block(node, outer) {
        const scope = new Scope(outer);
        return yield* this.inside(scope, () => this.statements(ts.isBlock(node) ? node.statements : [node], scope));
    }

    *statements(rows, scope) {
        for (const row of rows) {
            const way = yield* this.statement(row, scope);
            if (way !== null) {
                return way;
            }
        }
        return null;
    }

    // A full expression. Its temporaries end with it.
    *whole(scope, run) {
        const held = [];
        const way = yield* this.inside({ slots: held }, function* () {
            return { slot: yield* run(held) };
        });
        return way.slot;
    }

    // The value for a new owner, or the place that is lent.
    *value(node, scope) {
        return yield* this.whole(scope, held => this.owner(node, scope, held));
    }

    *owner(node, scope, held) {
        return this.consume(yield* this.expression(node, scope, held), held);
    }

    consume(slot, held) {
        const position = held.indexOf(slot);
        if (position < 0) {
            return new Loan(slot);
        }
        held.splice(position, 1);
        return new Slot(slot.take(), true);
    }

    // A number, a text or a truth value is copied. Everything else that is lent stays where it is.
    own(slot) {
        return slot instanceof Loan && (slot.value === null || typeof slot.value !== "object")
            ? new Slot(slot.value, false)
            : slot;
    }

    *test(node, scope) {
        const machine = this;
        return yield* this.whole(scope, function* (held) {
            return new Slot((yield* machine.expression(node, scope, held)).value, false);
        });
    }

    *statement(node, scope) {
        if (ts.isBlock(node)) {
            return yield* this.block(node, scope);
        }
        if (ts.isExpressionStatement(node)) {
            yield* this.test(node.expression, scope);
            return null;
        }
        if (ts.isVariableStatement(node)) {
            for (const row of node.declarationList.declarations) {
                yield* this.declare(row, scope);
            }
            return null;
        }
        if (ts.isIfStatement(node)) {
            if ((yield* this.test(node.expression, scope)).value) {
                return yield* this.block(node.thenStatement, scope);
            }
            return node.elseStatement === undefined ? null : yield* this.block(node.elseStatement, scope);
        }
        if (ts.isReturnStatement(node)) {
            return {
                way: "return",
                slot: node.expression === undefined ? undefined : this.own(yield* this.value(node.expression, scope)),
            };
        }
        if (ts.isThrowStatement(node)) {
            throw new Thrown((yield* this.test(node.expression, scope)).value);
        }
        if (ts.isBreakStatement(node)) {
            return { way: "break" };
        }
        if (ts.isContinueStatement(node)) {
            return { way: "continue" };
        }
        if (ts.isTryStatement(node)) {
            return yield* this.region(node, scope);
        }
        if (ts.isWhileStatement(node) || ts.isForStatement(node)) {
            return yield* this.loop(node, scope);
        }
        if (ts.isForOfStatement(node) && node.awaitModifier === undefined) {
            return yield* this.items(node, scope);
        }
        return this.unknown(node);
    }

    *declare(row, scope) {
        const slot = yield* this.value(row.initializer, scope);
        if (ts.isIdentifier(row.name)) {
            return scope.own(row.name.text, lends(row.type) ? slot : this.own(slot));
        }
        if (!(slot.value instanceof Parts) || row.name.elements.length !== slot.value.fields.size) {
            this.unknown(row);
        }
        for (const part of row.name.elements) {
            scope.own(part.name.text, slot.value.fields.get((part.propertyName ?? part.name).text));
        }
    }

    *loop(node, outer) {
        const scope = new Scope(outer),
            machine = this;
        return yield* this.inside(scope, function* () {
            for (const row of node.initializer?.declarations ?? []) {
                yield* machine.declare(row, scope);
            }
            const test = ts.isWhileStatement(node) ? node.expression : node.condition;
            while ((yield* machine.test(test, scope)).value) {
                machine.rounds += 1;
                if (machine.rounds > 100_000) {
                    throw new Error("The program does not end");
                }
                const way = yield* machine.block(node.statement, scope);
                if (way?.way === "break") {
                    return null;
                }
                if (way?.way === "return") {
                    return way;
                }
                if (node.incrementor !== undefined) {
                    yield* machine.test(node.incrementor, scope);
                }
            }
            return null;
        });
    }

    *items(node, outer) {
        const scope = new Scope(outer),
            machine = this;
        return yield* this.inside(scope, function* () {
            const source = yield* machine.value(node.expression, outer);
            scope.slots.push(source);
            while (true) {
                const item = yield* machine.advance(source.value);
                if (item === null) {
                    return null;
                }
                const round = new Scope(scope);
                round.own(node.initializer.declarations[0].name.text, item);
                const way = yield* machine.inside(round, () => machine.block(node.statement, round));
                if (way?.way === "break") {
                    return null;
                }
                if (way?.way === "return") {
                    return way;
                }
            }
        });
    }

    // Runs a part of a protected region, and gives an error like another way out.
    *attempt(run) {
        try {
            return yield* run();
        } catch (error) {
            if (error instanceof Thrown) {
                return error;
            }
            throw error;
        }
    }

    // The error stops here. So the results that it has taken the place of end now.
    *settled(way) {
        if (!(way instanceof Thrown) || way.lost.length === 0) {
            return way;
        }
        const after = yield* this.attempt(() => this.drop(way.lost));
        return new Thrown(after instanceof Thrown ? after.error : way.error, way.closing);
    }

    *region(node, scope) {
        let way = yield* this.attempt(() => this.block(node.tryBlock, scope));
        const handler = node.catchClause,
            finalizer = node.finallyBlock;
        if (way instanceof Thrown && handler !== undefined && !way.closing) {
            const { error } = yield* this.settled(way),
                inner = new Scope(scope);
            if (handler.variableDeclaration !== undefined) {
                inner.lend(handler.variableDeclaration.name.text, new Slot(error, false));
            }
            way = yield* this.attempt(() => this.block(handler.block, inner));
        }
        if (finalizer !== undefined) {
            way = yield* this.settled(way);
            const other = yield* this.attempt(() => this.block(finalizer, scope));
            if (other !== null) {
                // What has waited does not go on.
                const closing = way instanceof Thrown && way.closing;
                const left = way?.slot === undefined ? null : yield* this.attempt(() => this.drop([way.slot]));
                if (left instanceof Thrown) {
                    throw new Thrown(left.error, closing, other.slot === undefined ? (other.lost ?? []) : [other.slot]);
                }
                way = other instanceof Thrown ? new Thrown(other.error, closing || other.closing, other.lost) : other;
            }
        }
        if (way instanceof Thrown) {
            throw way;
        }
        return way;
    }

    // The call of a function whose inputs are ready. The result is a slot that the caller owns. `built` is the object of a
    // constructor. It is a local that comes after the inputs, and the result.
    *enter(node, outer, inputs, self, built = null) {
        const scope = new Scope(outer),
            machine = this;
        if (self !== null) {
            if (self.owns) {
                scope.own("this", new Slot(new Fields(self.take()), true));
            } else {
                scope.lend("this", self);
            }
        }
        node.parameters
            .filter(row => row.name.text !== "this")
            .forEach((row, i) => {
                if (inputs[i].owns) {
                    scope.own(row.name.text, inputs[i]);
                } else {
                    scope.lend(row.name.text, lends(row.type) ? inputs[i] : this.own(inputs[i]));
                }
            });
        // An arrow can leave inputs out.
        const count = node.parameters.filter(row => row.name.text !== "this").length;
        scope.slots.push(...inputs.slice(count));
        if (built !== null) {
            scope.slots.push(built);
        }
        const run = function* () {
            const way = yield* machine.settled(
                yield* machine.attempt(() =>
                    machine.inside(scope, function* () {
                        if (ts.isBlock(node.body)) {
                            const way = yield* machine.statements(node.body.statements, scope);
                            if (built === null) {
                                return way;
                            }
                            // The locals of the constructor come after it.
                            scope.slots.splice(scope.slots.indexOf(built), 1);
                            return { way: "return", slot: built };
                        }
                        return { way: "return", slot: yield* machine.value(node.body, scope) };
                    }),
                ),
            );
            if (way instanceof Thrown) {
                throw way;
            }
            return way?.slot ?? new Slot(null, true);
        };
        if (node.asteriskToken !== undefined) {
            return new Slot(new Running(run()), true);
        }
        if (!marked(node, K.AsyncKeyword)) {
            return yield* run();
        }
        const task = new Running(run());
        this.step(task);
        return new Slot(task, true);
    }

    // Goes on to the next suspension or to the end. The errors stay in the task.
    step(task) {
        try {
            const { done, value } = task.steps.next();
            if (!done) {
                return value;
            }
            task.state = "ended";
            task.result = value;
        } catch (error) {
            if (!(error instanceof Thrown)) {
                throw error;
            }
            task.state = "failed";
            task.error = error.error;
        }
        return null;
    }

    *advance(sequence) {
        if (sequence instanceof List) {
            return sequence.items.shift() ?? null;
        }
        const item = this.step(sequence);
        if (sequence.state === "failed") {
            throw new Thrown(sequence.error);
        }
        return sequence.state === "ended" ? null : item;
    }

    // Runs the cleanup of a body that waits. An error goes to the one who closes.
    *close(task) {
        if (task.state === "ended") {
            if (task.result !== null) {
                yield* this.empty(task.result);
            }
            return;
        }
        if (task.state === "failed") {
            return;
        }
        task.state = "failed";
        try {
            task.steps.throw(new Thrown(null, true));
        } catch (error) {
            if (!(error instanceof Thrown)) {
                throw error;
            }
            if (error.error !== null) {
                throw new Thrown(error.error);
            }
        }
    }

    *await(task) {
        do {
            yield waits;
            if (task.state === "ready") {
                this.step(task);
            }
        } while (task.state === "ready");
        if (task.state === "failed") {
            throw new Thrown(task.error);
        }
        return new Slot(task.result.take(), true);
    }

    made(value, held) {
        const slot = new Slot(value, true);
        held.push(slot);
        return slot;
    }

    *expression(node, scope, held) {
        if (ts.isParenthesizedExpression(node)) {
            return yield* this.expression(node.expression, scope, held);
        }
        if (ts.isIdentifier(node)) {
            return scope.find(node.text) ?? this.unknown(node);
        }
        if (node.kind === K.ThisKeyword) {
            return scope.find("this");
        }
        if (ts.isNumericLiteral(node)) {
            return this.made(Number(node.text), held);
        }
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
            return this.made(node.text, held);
        }
        if (node.kind === K.NullKeyword) {
            return this.made(null, held);
        }
        if (node.kind === K.TrueKeyword || node.kind === K.FalseKeyword) {
            return this.made(node.kind === K.TrueKeyword, held);
        }
        if (ts.isTemplateExpression(node)) {
            let text = node.head.text;
            for (const span of node.templateSpans) {
                text += String((yield* this.expression(span.expression, scope, held)).value) + span.literal.text;
            }
            return this.made(text, held);
        }
        if (ts.isConditionalExpression(node)) {
            const test = yield* this.expression(node.condition, scope, held);
            return yield* this.expression(test.value ? node.whenTrue : node.whenFalse, scope, held);
        }
        if (ts.isPropertyAccessExpression(node)) {
            return (
                this.member((yield* this.expression(node.expression, scope, held)).value, node.name.text, held) ??
                this.unknown(node)
            );
        }
        if (ts.isElementAccessExpression(node)) {
            const { value } = yield* this.expression(node.expression, scope, held);
            const key = (yield* this.expression(node.argumentExpression, scope, held)).value;
            const slot = value.items[key];
            if (slot === undefined) {
                throw new Thrown(new Failure("The index is out of range"));
            }
            return slot;
        }
        if (ts.isBinaryExpression(node)) {
            return yield* this.binary(node, scope, held);
        }
        if (ts.isArrayLiteralExpression(node)) {
            return this.made(new List(yield* this.inputs(node.elements, scope, held)), held);
        }
        if (ts.isObjectLiteralExpression(node)) {
            const slots = yield* this.inputs(
                node.properties.map(row => row.initializer),
                scope,
                held,
            );
            return this.made(new Parts(new Map(node.properties.map((row, i) => [row.name.text, slots[i]]))), held);
        }
        if (ts.isArrowFunction(node)) {
            return this.made(new Closure(node, scope, []), held);
        }
        if (ts.isAwaitExpression(node)) {
            const task = yield* this.owner(node.expression, scope, held);
            const machine = this;
            const slot = yield* this.inside({ slots: [task] }, function* () {
                return { slot: yield* machine.await(task.value) };
            });
            return this.made(slot.slot.take(), held);
        }
        if (ts.isYieldExpression(node)) {
            const item = yield* this.owner(node.expression, scope, held);
            try {
                yield item;
            } catch (error) {
                yield* this.empty(item);
                throw error;
            }
            return this.made(null, held);
        }
        if (ts.isNewExpression(node)) {
            return this.made(yield* this.build(node, scope, held), held);
        }
        if (ts.isCallExpression(node)) {
            return yield* this.call(node, scope, held);
        }
        return this.unknown(node);
    }

    member(value, name, held) {
        if (value instanceof Instance || value instanceof Parts) {
            return value.fields.get(name) ?? null;
        }
        if (value instanceof Fields) {
            return value.object.fields.get(name) ?? null;
        }
        if (value instanceof Failure && name === "message") {
            return this.made(value.text, held);
        }
        return null;
    }

    // The inputs are temporaries until all of them are there.
    *inputs(nodes, scope, held) {
        const slots = [];
        for (const node of nodes) {
            slots.push(yield* this.expression(node, scope, held));
        }
        return slots.map(slot => this.consume(slot, held));
    }

    *binary(node, scope, held) {
        const kind = node.operatorToken.kind;
        if (kind === K.EqualsToken) {
            const target = yield* this.target(node.left, scope, held),
                place = target instanceof Loan ? target.place : target;
            const next = yield* this.owner(node.right, scope, held);
            const old = new Slot(place.value, place.owns, place.full);
            place.arrive?.();
            Object.assign(place, { value: next.value, owns: place.keeps ?? next.owns, full: true });
            yield* this.empty(old);
            return place;
        }
        const left = yield* this.expression(node.left, scope, held);
        if (kind === K.PlusEqualsToken) {
            const right = yield* this.expression(node.right, scope, held);
            (left instanceof Loan ? left.place : left).value += right.value;
            return left;
        }
        const first = left.value,
            second = (yield* this.expression(node.right, scope, held)).value;
        switch (kind) {
            case K.PlusToken:
                return this.made(first + second, held);
            case K.MinusToken:
                return this.made(first - second, held);
            case K.AsteriskToken:
                return this.made(first * second, held);
            case K.SlashToken:
                if (second === 0) {
                    throw new Thrown(new Failure("Division by zero"));
                }
                return this.made(Math.trunc(first / second), held);
            case K.PercentToken:
                if (second === 0) {
                    throw new Thrown(new Failure("Division by zero"));
                }
                return this.made(first % second, held);
            case K.LessThanToken:
                return this.made(first < second, held);
            case K.GreaterThanToken:
                return this.made(first > second, held);
            case K.EqualsEqualsEqualsToken:
                return this.made(first === second, held);
            case K.ExclamationEqualsEqualsToken:
                return this.made(first !== second, held);
            default:
                return this.unknown(node);
        }
    }

    // A field that is set for the first time gets its place now, so the places are in the order of arrival.
    *target(node, scope, held) {
        if (ts.isPropertyAccessExpression(node)) {
            const object = (yield* this.expression(node.expression, scope, held)).value;
            if (object instanceof Instance && !object.fields.has(node.name.text)) {
                const slot = new Slot(null, false, false);
                const type = object.type.members.find(
                    row => ts.isPropertyDeclaration(row) && row.name.text === node.name.text,
                ).type;
                if (lends(type)) {
                    slot.keeps = false;
                }
                slot.arrive = () => {
                    object.fields.set(node.name.text, slot);
                    slot.arrive = undefined;
                };
                return slot;
            }
        }
        return yield* this.expression(node, scope, held);
    }

    *build(node, scope, held) {
        const name = node.expression.text,
            inputs = yield* this.inputs(node.arguments, scope, held);
        if (name === "Error") {
            return new Failure(inputs[0].value);
        }
        const type = this.classes.get(name) ?? this.unknown(node),
            object = new Instance(type);
        const body = type.members.find(ts.isConstructorDeclaration);
        if (body === undefined) {
            return object;
        }
        return (yield* this.enter(body, this.root, inputs, new Slot(object, false), new Slot(object, true))).take();
    }

    // A function that takes what it uses. A number stays where it is as well.
    capture(node, scope) {
        const taken = new Scope(scope),
            seen = new Set();
        const visit = row => {
            if (ts.isPropertyAccessExpression(row)) {
                return visit(row.expression);
            }
            if (ts.isIdentifier(row) && !seen.has(row.text)) {
                seen.add(row.text);
                const slot = scope.find(row.text);
                if (slot !== null && this.root.find(row.text) !== slot) {
                    if (typeof slot.value === "number") {
                        taken.lend(row.text, new Slot(slot.value, false));
                    } else if (slot.owns) {
                        taken.own(row.text, new Slot(slot.take(), true));
                    }
                }
            }
            ts.forEachChild(row, visit);
        };
        visit(node.body);
        return new Closure(node, taken, taken.slots);
    }

    *call(node, scope, held) {
        const callee = node.expression;
        if (ts.isIdentifier(callee) && scope.find(callee.text) === null) {
            const [input] = node.arguments;
            if (this.started && callee.text === "started") {
                const items = yield* this.expression(input, scope, held);
                const first = yield* this.advance(items.value);
                if (first === null) {
                    throw new Error("The sequence did not yield.");
                }
                yield* this.empty(first);
                return items;
            }
            if (callee.text === "comptime") {
                return yield* this.expression(input, scope, held);
            }
            if (callee.text === "record") {
                this.events.push(new Slot((yield* this.expression(input, scope, held)).value, true));
                return this.made(null, held);
            }
            if (callee.text === "notes") {
                return this.made(new List(this.events.splice(0)), held);
            }
            if (callee.text === "init") {
                return this.made(new Word((yield* this.expression(input, scope, held)).value), held);
            }
            if (callee.text === "load" || callee.text === "store") {
                const word = (yield* this.expression(input, scope, held)).value;
                if (!(word instanceof Word)) {
                    this.unknown(node);
                }
                if (callee.text === "load") {
                    return this.made(word.number, held);
                }
                word.number = (yield* this.expression(node.arguments[1], scope, held)).value;
                return this.made(null, held);
            }
            if (callee.text !== "move") {
                this.unknown(node);
            }
            if (ts.isArrowFunction(input)) {
                return this.made(this.capture(input, scope), held);
            }
            const slot = yield* this.expression(input, scope, held);
            return held.includes(slot) ? slot : this.made(slot.take(), held);
        }
        if (ts.isPropertyAccessExpression(callee)) {
            const receiver = yield* this.expression(callee.expression, scope, held),
                name = callee.name.text;
            const { value } = receiver;
            // The generated views contain only read grants. A clone keeps those grants.
            if (name === "clone") {
                if (typeof value === "number") {
                    return this.made(value, held);
                }
                if (!(value instanceof Instance)) {
                    this.unknown(node);
                }
                const copy = new Instance(value.type);
                for (const [key, field] of value.fields) {
                    if (field.owns || !field.full) {
                        this.unknown(node);
                    }
                    copy.fields.set(key, new Slot(field.value, false));
                }
                return this.made(copy, held);
            }
            if (value instanceof Instance) {
                const method =
                    value.type.members.find(row => ts.isMethodDeclaration(row) && row.name.text === name) ??
                    this.unknown(node);
                const self = method.parameters.find(row => row.name.text === "this"),
                    ends = isOwned(self?.type);
                const inputs = yield* this.inputs(node.arguments, scope, held);
                const slot = ends ? this.consume(receiver, held) : new Slot(value, false);
                const returned = yield* this.enter(method, this.root, inputs, slot);
                return lends(method.type) ? returned : this.made(returned.take(), held);
            }
            const inputs = yield* this.inputs(node.arguments, scope, held);
            const result = yield* this.library(value, name, inputs) ?? this.unknown(node);
            return this.made(result, held);
        }
        const { value } = yield* this.expression(callee, scope, held);
        if (!(value instanceof Closure)) {
            this.unknown(node);
        }
        const inputs = yield* this.inputs(node.arguments, scope, held);
        return this.made((yield* this.enter(value.node, value.scope, inputs, null)).take(), held);
    }

    library(value, name, inputs) {
        const machine = this;
        if (value instanceof List && name === "push") {
            return (function* () {
                value.items.push(inputs[0]);
                return null;
            })();
        }
        if (value instanceof List && name === "len") {
            return (function* () {
                return value.items.length;
            })();
        }
        if (value instanceof List && name === "remove") {
            return (function* () {
                const [item] = value.items.splice(inputs[0].value, 1);
                if (!item) {
                    throw new Thrown(new Failure("The index is out of range"));
                }
                return item.take();
            })();
        }
        if (value instanceof List && name === "clear") {
            return (function* () {
                yield* machine.release(value);
                return null;
            })();
        }
        return null;
    }

    // What an exported function gives. A task runs to its end.
    run(name, given) {
        const { value } = this.root.find(name),
            steps = this.enter(
                value.node,
                this.root,
                given.map(row => new Slot(row, false)),
                null,
            );
        let { value: slot } = steps.next();
        if (slot.value instanceof Running) {
            const task = slot.value;
            while (task.state === "ready") {
                this.step(task);
            }
            if (task.state === "failed") {
                throw new Error(task.error.text);
            }
            slot = task.result;
        }
        return slot.value;
    }
}

// The receiver of a method that ends its object. Its fields end one by one, and there is no hook.
class Fields extends Parts {
    constructor(object) {
        super(new Map());
        this.object = object;
        this.fields = object.fields;
    }
}

// The result of the function, or the text of its error.
export function modelled(text, name, given = []) {
    try {
        return { gives: new Machine(text).run(name, given) };
    } catch (error) {
        if (error instanceof Thrown) {
            return { throws: error.error.text };
        }
        throw error;
    }
}
