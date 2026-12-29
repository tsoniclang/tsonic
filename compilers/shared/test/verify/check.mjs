import assert from "node:assert/strict";
import { build, compileChecker, describe } from "./bodies.mjs";

// Checks a body with the compiled client, and reads what the client says about it.
export const most = 0xffff_ffff;
export const text = " ".repeat(20000);
export let client, known;
// Each test file calls this before its tests.
export async function start() {
    client = await compileChecker();
    known = describe(client);
}

// Instances are { fails, completes }. A body that throws makes one fail. The body of the test has the first number, so there is
// always one.
export function effectsOf(given) {
    const instances = given.length === 0 ? [{ fails: false, completes: true }] : given;
    const summaries = client.createSummaries(instances.length, known);
    for (const { completes } of instances) {
        client.declare(summaries, completes, false);
    }
    instances.forEach(({ fails }, instance) => {
        const operations = [{ kind: "set", to: 0 }];
        if (fails) {
            operations.push({ kind: "throw", error: 0 });
        }
        client.giveBody(
            summaries,
            instance,
            build(client, known, { slots: [{ kind: "temporary" }], operations }),
            known,
        );
    });
    return client.solveAll(summaries);
}

// The functions that most bodies call.
export const instances = [
    { fails: false, completes: true },
    { fails: true, completes: true },
    { fails: true, completes: false },
];

// An operation is its number, the closing brace of a scope is `}` and its operation, a slot is `s`, and field 1 of type 4 is `t4.1`.
export function label(position) {
    if (position === most) {
        return "nowhere";
    }
    if (position < 5000) {
        return String(position);
    }
    if (position < 10000) {
        return "}" + (position - 5000);
    }
    if (position < 15000) {
        return "s" + (position - 10000);
    }
    return "t" + Math.floor((position - 15000) / 20) + "." + ((position - 15000) % 20);
}

export function check(body, instances = [], work = most) {
    const answer = client.check(
        build(client, known, body),
        effectsOf(instances),
        client.answersFor(text, known, body.terminal ? "finish" : body.waiting ? "suspend" : ""),
        work,
    );
    const finds = [];
    for (let i = 0; i < client.findings(answer); i += 1) {
        const code = client.codeAt(answer, i);
        assert.equal(client.foundLength(answer, i), { LOCAL01: 1, FIELD05: 2 }[code] ?? 0, code);
        const related = label(client.declaredAt(answer, i));
        assert.equal(
            client.declaredLength(answer, i),
            ["FINISH02", "ARROW02"].includes(code) && related.startsWith("s") ? 3 : 0,
            code,
        );
        finds.push([code, label(client.foundAt(answer, i)), related].join(" "));
    }
    const result = { answer, stopped: client.stopped(answer), finds: finds.sort(), exits: null };
    if (!client.accepted(answer)) {
        return result;
    }
    // Compare structural edges first. The execution pass checks every local context.
    const sites = [...exitsOf(answer, body).keys()].map(key => key.split(" ", 3).join(" "));
    result.exits = [...new Set(sites)].sort();
    return result;
}

const contextKey = context =>
    context === null ? null : [client.waitingKey(context), client.closingKey(context)].join(" ");

export function exitsOf(answer, body) {
    const result = new Map();
    for (let scope = 0; scope < (body.scopes ?? 1); scope += 1) {
        for (let i = 0; i < client.exits(answer, scope); i += 1) {
            const key = [
                scope,
                client.exitOperation(answer, scope, i),
                client.exitWay(answer, scope, i),
                contextKey(client.exitContext(answer, scope, i)),
            ].join(" ");
            assert.ok(!result.has(key), "exit twice: " + key);
            result.set(key, client.exitSteps(answer, scope, i));
        }
    }
    return result;
}

// What waits for the finalizer: the operation and its way, and the slot with the error or the result.
export const waits = (answer, { id }) =>
    count(client.waitCount(answer, id), i =>
        [client.waitOperation(answer, id, i), client.waitWay(answer, id, i), client.waitSlot(answer, id, i) - 1].join(
            " ",
        ),
    ).sort();
export const count = (length, make) => Array.from({ length }, (_, i) => make(i));

// A Select can reach the same action through both arms. Decode its work once
// per body. The caller still chooses the arm separately on each execution.
export function steps(answer, list, actions = new Map(), decoded = new Map()) {
    return count(client.stepCount(list), i => {
        const id = client.stepAction(list, i);
        if (decoded.has(id)) {
            const saved = decoded.get(id);
            assert.ok(saved, "cycle through cleanup action " + id);
            return saved;
        }
        decoded.set(id, null);
        const flag = client.stepFlag(answer, list, i);
        let step;
        if (client.isEither(answer, list, i)) {
            const first = steps(answer, client.firstSteps(answer, list, i), actions, decoded);
            const second = steps(answer, client.secondSteps(answer, list, i), actions, decoded);
            step = { flag, first, second };
        } else {
            const fields = count(client.releasedDepth(answer, list, i), depth =>
                client.releasedField(answer, list, i, depth),
            );
            step = {
                flag,
                plain: client.isPlain(answer, list, i),
                place: [client.releasedSlot(answer, list, i), ...fields],
            };
        }
        actions.set(step, id);
        decoded.set(id, step);
        return step;
    });
}

// The facts as the reference reads them.
export function plain(answer, body) {
    const exits = exitsOf(answer, body),
        actions = new Map(),
        decoded = new Map();
    const unvisited = new Set(exits.keys());
    const read = list => steps(answer, list, actions, decoded);
    // A hand example can omit the context only if the interval is unique.
    function exit(scope, operation, way, context) {
        const prefix = [scope, operation, way].join(" ") + " ";
        let key;
        if (context === undefined) {
            const matches = [...exits.keys()].filter(name => name.startsWith(prefix));
            assert.equal(matches.length, 1, "missing or ambiguous exit " + prefix);
            key = matches[0];
        } else {
            key = prefix + contextKey(context);
        }
        assert.ok(exits.has(key), "missing exit " + key);
        unvisited.delete(key);
        return read(exits.get(key));
    }
    const changes = (flag, value) =>
        count(client.changeCount(answer, flag, value), i => ({
            value,
            operation: client.changeOperation(answer, flag, value, i),
            way: client.changeWay(answer, flag, value, i),
            context: contextKey(client.changeContext(answer, flag, value, i)),
            unless: client.changeUnless(answer, flag, value, i),
        }));
    return {
        action: step => actions.get(step),
        exit,
        unvisited,
        contextKey,
        root: client.rootContext(),
        enter: (guard, source) => client.finalizerContext(answer, source.operation, source.way, source.context, guard),
        install: (operation, context) => client.installation(client.previousSteps(answer, operation, context)),
        previous: (operation, context = null) => read(client.previousSteps(answer, operation, context)),
        flags: count(client.flags(answer), flag => ({
            scope: client.flagScope(answer, flag),
            start: client.flagStart(answer, flag),
            changes: [...changes(flag, true), ...changes(flag, false)],
        })),
    };
}
