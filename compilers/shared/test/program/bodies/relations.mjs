import assert from "node:assert/strict";

// The relations inside one selected body, and between a call and the body that it calls.
// Every target reads these rows without a check of its own, so a broken relation is a wrong program.

const statementFields = new Set(["children", "body", "yes", "no", "miss", "initial", "step", "finalizer"]);
const declaringFields = ["binding", "item", "left", "right", "error"];

const isObject = value => value !== null && typeof value === "object";
const isTagged = value => isObject(value) && "tag" in value && "value" in value && Object.keys(value).length === 2;
const plain = value => (isTagged(value) ? value.value : value);
const isReference = value =>
    isObject(value) &&
    typeof value.owner?.serial === "number" &&
    typeof value.position === "number" &&
    Object.keys(value).length === 2;
const isUse = value => isObject(value) && "expression" in value && "handoff" in value && "observe" in value;
const list = value => (Array.isArray(value) ? value : [value]);

function same(first, second) {
    const a = plain(first);
    const b = plain(second);
    if (a === b) {
        return true;
    }
    if (!isObject(a) || !isObject(b)) {
        return false;
    }
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => same(a[key], b[key]));
}

// The uses, statements and bindings that one row names, in the order of its fields.
function parts(kind) {
    const found = { uses: [], statements: [], declared: [] };
    const declare = reference => reference && found.declared.push(plain(reference));
    const visit = (value, field) => {
        const row = plain(value);
        if (isUse(row)) {
            found.uses.push({ use: row, field });
        } else if (isReference(row)) {
            if (statementFields.has(field)) {
                found.statements.push(row);
            }
        } else if (Array.isArray(row)) {
            row.forEach(item => visit(item, field));
        } else if (isObject(row) && field !== "target" && field !== "waiting") {
            for (const name of declaringFields) {
                if (isReference(row[name])) {
                    declare(row[name]);
                }
            }
            if (field === "protocol") {
                declare(row.index);
            }
            for (const name of Object.keys(row)) {
                visit(row[name], name);
            }
        }
    };
    visit(kind, "");
    return found;
}

class Relations {
    constructor(api, body, narrowed) {
        this.api = api;
        this.narrowed = narrowed;
        this.body = body;
        this.expressionParents = body.rows.expressions.map(() => 0);
        this.statementParents = body.rows.statements.map(() => 0);
        this.declarations = body.bindings.map(() => 0);
        this.scopes = [];
        this.sequences = new Set(
            body.rows.statements
                .map(row => plain(row.kind))
                .filter(kind => kind.children && kind.scope)
                .map(kind => kind.scope.position),
        );
    }

    expect(good, relation, place) {
        assert.ok(good, `${relation}: ${place} in body ${this.body.number} ${this.body.definition.name}`);
    }

    owners() {
        const own = this.body.owner.serial;
        const seen = new Set();
        const visit = (value, path) => {
            if (!isObject(value) || seen.has(value)) {
                return;
            }
            if (isReference(value)) {
                this.expect(value.owner.serial === own, "a reference belongs to its body", path);
                return;
            }
            seen.add(value);
            for (const key of Object.keys(value)) {
                visit(value[key], path.length < 200 ? path + "." + key : path);
            }
        };
        const { rows, bindings, signature, initial, root } = this.body;
        visit({ ...rows, bindings, signature, initial, root }, "");
    }

    binding(reference, place) {
        const row = this.body.bindings[reference.position];
        this.expect(row !== undefined, "a binding exists", place);
        if (this.sequences.has(row.scope.position)) {
            this.expect(this.scopes.includes(row.scope.position), "a binding is used inside its scope", place);
        }
        return row;
    }

    events(row, position, tag) {
        row.events.forEach((event, phase) => {
            const place = `event ${phase} of row ${position}`;
            const { node } = event.point;
            const own = this.api.variantNode(node) === tag && plain(node).position === position;
            this.expect(own && event.point.phase === phase, "an event is stored at its point", place);
            this.expect(!event.reachable || row.reachable, "a reachable event has a reachable row", place);
            const outcomes = plain(event.outcomes);
            this.expect(!Array.isArray(outcomes) || outcomes.length !== 1, "one context is not a list", place);
            for (const outcome of list(outcomes)) {
                const receiver = outcome.completesReceiver || outcome.conditionalReceiver;
                this.expect(!receiver || outcome.completed !== null, "a completed receiver has an outcome", place);
            }
        });
    }

    point(point, relation, place) {
        const rows =
            this.api.variantNode(point.node) === "Expression" ? this.body.rows.expressions : this.body.rows.statements;
        const events = rows[plain(point.node).position]?.events;
        this.expect(events !== undefined && point.phase < events.length, relation, place);
    }

    use(use, field) {
        const position = use.expression.position;
        const row = this.body.rows.expressions[position];
        const place = `${field} ${position}`;
        this.expect(row !== undefined, "an operand exists", place);
        this.expressionParents[position] += 1;
        const { node } = use.observe;
        const observed = this.api.variantNode(node) === "Expression" && plain(node).position === position;
        this.expect(observed, "an operand is observed at itself", place);
        if (use.save !== null) {
            const home = this.binding(plain(use.save), place);
            const fits = same(home.type, row.type) || use.convert !== null;
            this.expect(fits, "a home has the type of its value", place);
            this.expect(!use.sourceUnchanged, "a saved value does not count as unchanged", place);
        }
        if (use.dropped !== null) {
            this.expect(use.discarded && use.save === null, "only a dropped result without a home names one", place);
            const home = this.binding(plain(use.dropped), place);
            this.expect(home === undefined || home.temporary, "a dropped result lies in a temporary", place);
        }
        for (const selector of use.selectors) {
            this.binding(plain(selector), place);
        }
        for (const support of use.support) {
            const root = plain(support.backing.root);
            if (isReference(root)) {
                this.binding(root, place);
            }
        }
        if (use.wholeBacking !== null) {
            const whole = use.support.filter(support => support.part.length === 0);
            const single = whole.length === 1 && same(whole[0].backing, use.wholeBacking);
            this.expect(single, "the whole backing is the one whole support", place);
        }
        const lends = this.api.variantAccess(use.access) === "Lend";
        this.expect((use.activation !== null) === lends, "exactly a loan is activated", place);
        this.point(use.handoff, "a handoff names an event", place);
        for (const point of [use.convert, use.decision]) {
            if (point !== null) {
                this.point(point, "a conversion or decision names an event", place);
            }
        }
        this.expression(position);
    }

    expression(position) {
        const row = this.body.rows.expressions[position];
        const kind = plain(row.kind);
        const root = plain(kind.root ?? null);
        if (isReference(root)) {
            const source = this.binding(root, `read ${position}`);
            const fits = same(source.type, row.type) || this.narrowed(source.type.position, row.type.position);
            this.expect(fits, "a read has the type of its binding", `read ${position}`);
        }
        this.events(row, position, "Expression");
        for (const { use, field } of parts(kind).uses) {
            this.use(use, field);
        }
    }

    statement(reference) {
        const position = reference.position;
        const row = this.body.rows.statements[position];
        this.expect(row !== undefined, "a statement exists", String(position));
        this.statementParents[position] += 1;
        const kind = plain(row.kind);
        const opens = kind.children && kind.scope;
        if (opens) {
            this.scopes.push(kind.scope.position);
        }
        this.events(row, position, "Statement");
        const found = parts(kind);
        found.declared.forEach(binding => (this.declarations[binding.position] += 1));
        found.uses.forEach(({ use, field }) => this.use(use, field));
        // Several labels of a switch can lead to the same statement.
        const shared = new Map(found.statements.map(child => [child.position, child]));
        (kind.arms ? [...shared.values()] : found.statements).forEach(child => this.statement(child));
        if (opens) {
            this.scopes.pop();
        }
    }

    declared() {
        const { parameters, captures, receiver, implicit, homes } = this.body.signature;
        const given = [
            ...parameters,
            ...captures,
            ...(receiver ? [receiver] : []),
            ...implicit.map(row => row.binding),
            ...homes.map(row => row.home),
        ];
        given.forEach(reference => (this.declarations[plain(reference).position] += 1));
        this.body.bindings.forEach((binding, position) => {
            const place = `binding ${position} ${binding.name ?? ""}`;
            this.expect(this.declarations[position] <= 1, "a binding is declared once", place);
        });
    }

    parents() {
        for (const [name, counts] of [
            ["statement", this.statementParents],
            ["expression", this.expressionParents],
        ]) {
            counts.forEach((count, position) =>
                this.expect(count === 1, `one parent for each ${name}`, `${position} has ${count}`),
            );
        }
    }
}

// Follows the exit of one cleanup entry without the optional steps. No value is ended twice, and the path ends.
function exitPath(relations, cleanup, first, number) {
    const ended = new Set();
    const end = work => {
        const value = plain(work)?.value;
        if (value?.root) {
            const key = JSON.stringify(value);
            relations.expect(!ended.has(key), "a value is ended once on an exit", `entry ${number} ${key}`);
            ended.add(key);
        }
    };
    const visited = new Set();
    const visit = (row, kind, position) => {
        const key = `${kind} ${position}`;
        relations.expect(row !== undefined, "the next part of an exit exists", `entry ${number} ${key}`);
        relations.expect(!visited.has(key), "the path of an exit ends", `entry ${number} ${key}`);
        visited.add(key);
        return row;
    };
    let entry = visit(first, "entry", number);
    while (entry) {
        const start = plain(entry.start);
        const region = entry.scope ? cleanup.regions[entry.scope.position] : null;
        const ends = plain(region?.form)?.ends;
        if (typeof start?.index === "number" && ends) {
            ends.slice(start.index)
                .filter(row => !row.condition)
                .forEach(row => end(row.work));
        }
        for (let step = start?.plan ? start : null; step;) {
            const plan = step.plan.position;
            const row = plain(
                visit(cleanup.generals[plan]?.steps[step.position], `step of plan ${plan}`, step.position),
            );
            if (!row.sample) {
                end(row.work);
            }
            const next = plain(row.sample ? row.no : row.success);
            step = next?.plan ? next : null;
        }
        const next = plain(entry.success);
        entry =
            typeof next?.position === "number" ? visit(cleanup.entries[next.position], "entry", next.position) : null;
    }
}

// `narrowed` tells whether the second type is a part of the first one, which is a union. Both are given by number.
export function checkRelations(api, body, narrowed) {
    const relations = new Relations(api, body, narrowed);
    relations.owners();
    relations.statement(plain(body.root));
    relations.parents();
    relations.declared();
    const cleanup = body.rows.cleanup.all;
    cleanup.entries.forEach((entry, number) => exitPath(relations, cleanup, entry, number));
}

// `bodies` has every selected body of one domain under its instance.
export function checkCalls(api, body, bodies, narrowed) {
    const relations = new Relations(api, body, narrowed);
    body.rows.expressions.forEach((row, position) => {
        const kind = plain(row.kind);
        if (!isObject(kind) || !("target" in kind) || !("invoke" in kind)) {
            return;
        }
        const call = kind.target;
        const place = `call ${position}`;
        const target =
            api.variantTarget(call.target) === "Instance" ? bodies.get(plain(call.target).position) : undefined;
        if (target === undefined) {
            return;
        }
        const { receiver, parameters, result } = target.signature;
        const formals = [...(receiver ? [receiver] : []), ...parameters];
        const inputs = [...(kind.receiver ? [kind.receiver] : []), ...kind.inputs];
        relations.expect(inputs.length === formals.length, "a call gives every input", place);
        if (!target.canSuspend) {
            // A proof can choose the function for fewer alternatives of a union.
            const [given, wanted] = [result.type.position, row.type.position];
            const fits = same(row.type, result.type) || narrowed(given, wanted) || narrowed(wanted, given);
            relations.expect(fits, "a call has the type of the result", place);
        }
        inputs.forEach((use, index) => {
            const formal = target.bindings[plain(formals[index]).position];
            const given = body.rows.expressions[use.expression.position];
            // The same proof chooses the alternatives that the function takes from a union.
            const part = narrowed(given.type.position, formal.type.position);
            const fits = same(formal.type, given.type) || use.convert !== null || part;
            relations.expect(fits, "an input has the type of its parameter", `${place} input ${index}`);
        });
    });
}
