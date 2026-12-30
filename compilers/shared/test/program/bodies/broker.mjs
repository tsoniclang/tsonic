import assert from "node:assert/strict";
import { followCleanup } from "./execution/selected/cleanup.mjs";

// Exercise the actual exits published for executor/broker.retire. Each
// reader locates the operation in its own representation. No operation
// number, binding position, source offset or proof label crosses between them.
function trial(which, failures) {
    const events = [];
    // Each probe starts at one real departure. At the second exchange,
    // pending has already changed. Outside the lock both have changed.
    const installed = new Set();
    if (which !== "lock" && which !== "pending") {
        installed.add("pending");
    }
    if (which !== "lock" && which !== "pending" && which !== "notifications") {
        installed.add("notifications");
    }
    return {
        release(name) {
            const action = name === "guard" ? "unlock" : "end " + name + (installed.has(name) ? " new" : " old");
            events.push(action);
            return failures.includes(action) ? action : null;
        },
        install(name) {
            assert.ok(!installed.has(name), "duplicate install " + name);
            installed.add(name);
            events.push("install " + name);
        },
        result(error) {
            return { events, error };
        },
    };
}

// The installed host can require physical storage for both exchanged
// collections even when their values have no observable end.
export function compareBrokerIntervals(api, body) {
    const root = api.textStatement(body, body.root).kind.value;
    const owners = new Map();
    function collect(sequence) {
        for (const child of sequence.children) {
            const { kind } = api.textStatement(body, child);
            if (api.variantStatement(kind) === "Sequence") {
                collect(kind.value);
            } else if (api.variantStatement(kind) === "Declare") {
                const id = kind.value.binding;
                const name = api.textBinding(body, id.position).name;
                if (["pending", "notifications", "guard"].includes(name)) {
                    assert.ok(!owners.has(name));
                    owners.set(name, kind.value);
                }
            }
        }
    }
    collect(root);
    assert.deepEqual([...owners.keys()], ["pending", "notifications", "guard"]);
    const retained = [...owners.values()].map(row => row.binding);
    const plan = api.textRetainedCleanup(body, retained);
    const region = plan.regions[root.scope.position];
    assert.equal(api.variantRegion(region.form), "Ordered");
    const names = region.form.value.ends.map(end => {
        const storage = api.variantWork(end.work) === "ReleaseStorage";
        const id = storage ? end.work.value.binding : end.work.value.value.root.value;
        const name = api.textBinding(body, id.position).name;
        assert.equal(end.condition, null);
        if (storage) {
            assert.equal(end.fails, false);
        }
        assert.equal(api.variantAcquisition(end.activeFrom), "Point");
        assert.deepEqual(end.activeFrom.value, owners.get(name).complete);
        return name;
    });
    assert.deepEqual(names, ["notifications", "pending"]);
}

function selectedExchanges(api, cleanup, rows, name, contexts) {
    const stores = new Map();
    for (const row of rows) {
        if (api.variantStatement(row.kind) !== "Store") {
            continue;
        }
        const op = row.kind.value;
        const base = op.place.place;
        if (!base || base.path.length || api.variantRoot(base.root) !== "BindingRef") {
            continue;
        }
        const destination = base.root.value;
        const id = name(destination);
        if (id !== "notifications" && id !== "pending") {
            continue;
        }
        const answers = contexts(row, op.replace);
        assert.equal(answers.length, 1);
        const key = answers[0].replacement;
        const installation = cleanup.entries[key.position].install;
        assert.deepEqual(installation.destination, base);
        assert.deepEqual(installation.at, op.install);
        assert.ok(!stores.has(id));
        stores.set(id, { destination, key, at: op.install, input: op.value });
    }
    assert.deepEqual([...stores.keys()], ["pending", "notifications"]);
    assert.notDeepEqual(stores.get("pending").key, stores.get("notifications").key);

    return stores;
}

function finalizerNotification(api, cleanup, protectedStatement, statement, contexts) {
    const finalizerRow = statement(protectedStatement.finalizer);
    const finalizer = finalizerRow.kind.value;
    // Enter using the destination index, then resolve each later event
    // against that active chain. The two normal arrivals resume at the
    // same point but owe different continuations.
    const enter = finalizerRow.events[finalizer.enter.phase];
    const finish = finalizerRow.events[finalizer.fallthrough.phase];
    // All waits enter alike. Only the failed wait still owes both
    // outer ends on resumption. The two normal exits share local work.
    assert.deepEqual(api.nativeGroups(cleanup, enter), [{ representative: 0, indices: [0, 1, 2] }]);
    assert.deepEqual(api.nativeGroups(cleanup, finish), [
        { representative: 0, indices: [0, 2] },
        { representative: 1, indices: [1] },
    ]);
    const indices = new Set();
    for (const [i, row] of contexts(finalizerRow, finalizer.enter).entries()) {
        const active = api.eventAt(enter, i).context;
        assert.deepEqual(active, row.context);
        assert.equal(api.eventIndex(enter, active), i);
        const index = api.eventIndex(finish, active);
        assert.deepEqual(api.eventAt(finish, index).context, active);
        indices.add(index);
    }
    assert.equal(indices.size, contexts(finalizerRow, finalizer.fallthrough).length);
    const normal = contexts(finalizerRow, finalizer.fallthrough)
        .map(row => row.context.waiting[0])
        .filter(wait => api.variantReason(wait.pending.reason) === "Normal");
    assert.equal(normal.length, 2);
    for (const wait of normal) {
        assert.deepEqual(wait.resume[0].value, protectedStatement.after);
    }
    const protectedRow = statement(protectedStatement.after.node.value);
    const completed = contexts(protectedRow, protectedStatement.after);
    assert.equal(completed.length, 1);
    assert.ok(completed[0].completed.value.transfer.crossed.length > 0);
    const traversal = finalizer.children.map(statement).find(row => api.variantStatement(row.kind) === "Traversal");
    const testEvent = traversal.events.find(event => api.phaseName(event.phase) === "Test");
    assert.ok(testEvent);
    assert.deepEqual(api.nativeGroups(cleanup, testEvent), [{ representative: 0, indices: [0, 1, 2] }]);
    const notify = statement(statement(traversal.kind.value.body).kind.value.children[0]);

    return notify;
}

function selectedRoutes(api, body) {
    const cleanup = api.textCleanup(body);
    const statement = ref => api.textStatement(body, ref);
    const expression = use => api.textExpression(body, use.expression);
    const name = ref => api.textBinding(body, ref.position).name;
    function contexts(row, point) {
        const event = row.events[point.phase];
        assert.deepEqual(event.point, point);
        assert.ok(event.reachable);
        const set = event.outcomes;
        return api.variantContexts(set) === "Outcomes" ? [set.value] : set.value;
    }
    function exits(row, point, way) {
        return contexts(row, point).flatMap(answer => {
            const outcome = answer[way];
            if (!outcome) {
                return [];
            }
            assert.equal(api.variantOutcome(outcome), "Path");
            return [outcome.value.transfer];
        });
    }
    const root = statement(body.root);
    const declarations = root.kind.value.children.map(statement);
    const region = cleanup.regions[root.kind.value.scope.position];
    assert.equal(api.variantRegion(region.form), "Ordered");
    const ends = region.form.value.ends;
    assert.deepEqual(
        ends.map(end => name(end.work.value.value.root.value)),
        ["notifications", "pending"],
    );
    for (const end of ends) {
        const id = end.work.value.value.root.value;
        const declaration = declarations.find(
            row => api.variantStatement(row.kind) === "Declare" && row.kind.value.binding.position === id.position,
        );
        assert.equal(api.variantAcquisition(end.activeFrom), "Point");
        assert.deepEqual(end.activeFrom.value, declaration.kind.value.complete);
        assert.equal(end.condition, null);
        assert.equal(end.fails, true);
    }
    const lock = declarations.find(row =>
        row.kind.value.children?.some(child => {
            const candidate = statement(child).kind;
            return api.variantStatement(candidate) === "Declare" && name(candidate.value.binding) === "guard";
        }),
    );
    const rows = lock.kind.value.children.map(statement);
    function call(use) {
        const node = expression(use);
        assert.equal(api.variantExpression(node.kind), "Call");
        const paths = exits(node, node.kind.value.invoke, "failed");
        assert.equal(node.kind.value.target.fails, paths.length > 0);
        return paths;
    }
    const stores = selectedExchanges(api, cleanup, rows, name, contexts);
    const initialMap = declarations.find(
        row => api.variantStatement(row.kind) === "Declare" && name(row.kind.value.binding) === "notifications",
    );
    assert.deepEqual(call(initialMap.kind.value.initial), []);
    const exchange = expression(stores.get("notifications").input).kind.value;
    assert.deepEqual(call(exchange.inputs[1]), []);
    const protectedStatement = declarations.find(row => api.variantStatement(row.kind) === "Protected").kind.value;
    const protectedCall = expression(
        statement(statement(protectedStatement.body).kind.value.children[0]).kind.value.value,
    );
    const [inside] = contexts(protectedCall, protectedCall.kind.value.invoke);
    const handler = inside.failed.value.transfer.arrival.value;
    assert.deepEqual(handler.handler, protectedStatement.handler.body);
    assert.deepEqual(handler.error, protectedStatement.handler.error);
    const notify = finalizerNotification(api, cleanup, protectedStatement, statement, contexts);
    const branch = declarations.find(row => api.variantStatement(row.kind) === "Branch").kind.value;
    const posts = expression(expression(branch.test).kind.value.right).kind.value.left;
    const routes = {
        lock: call(rows[0].kind.value.initial),
        unlocked: exits(lock, lock.kind.value.fallthrough, "completed"),
        posts: call(posts),
        callback: call(notify.kind.value.value),
        finish: exits(root, root.kind.value.fallthrough, "left"),
    };
    return (which, failures) => {
        const store = stores.get(which);
        const departures = store ? [{ entry: store.key }] : routes[which];
        assert.ok(departures.length, "no selected " + which);
        return departures.map(transfer => {
            const run = trial(which, failures);
            let key = transfer.entry;
            let incoming = null;
            if (!store && api.variantReason(transfer.pending.reason) === "Raise") {
                assert.ok(transfer.pending.payload);
                assert.equal(api.variantArrival(transfer.arrival), "Finish");
                const decision = cleanup.entries[key.position].failure;
                assert.equal(api.variantFailure(decision), "EnterCleanup");
                key = decision.value.entry;
                assert.deepEqual(cleanup.entries[key.position].scope, decision.value.scope);
                incoming = which;
            }
            const end = work => {
                assert.equal(api.variantRoot(work.value.root), "BindingRef");
                assert.equal(work.value.path.length, 0);
                return run.release(name(work.value.root.value));
            };
            const pending = store && { ...store, write: destination => run.install(name(destination)) };
            const result = followCleanup(api, cleanup, key, incoming, { end, pending });
            return run.result(result);
        });
    };
}

function notificationCalls(finalizer, positions, operation) {
    const notifications = [];
    function calls(run) {
        for (const i of positions(run)) {
            const op = operation(i);
            if (op.target?.value.callee) {
                notifications.push(i);
            }
            if (op.body) {
                calls(op.body);
            }
            if (op.yes) {
                calls(op.yes);
            }
            if (op.no) {
                calls(op.no);
            }
            if (op.step) {
                calls(op.step);
            }
        }
    }
    calls(finalizer.body);
    assert.ok(notifications.length);

    return notifications;
}

function proofRoutes(code, names) {
    const { body, facts } = code;
    const { rows } = body;
    const positions = run => rows.pool.positions.rows.slice(run.first, run.first + run.count);
    const name = place => rows.slots.rows[rows.places.rows[place.position].root.value.position].name?.text;
    const operation = i => rows.operations.rows[i].operation.value;
    const routes = { pending: [], notifications: [], lock: [], unlocked: [], posts: [], callback: [], finish: [] };
    const root = positions(body.root);
    const last = root.at(-1);
    assert.ok(operation(last).exit);
    const protectedBlock = root
        .map(operation)
        .flatMap(op => (op.body ? positions(op.body).map(operation) : []))
        .find(op => op.finalizer);
    const notifications = notificationCalls(protectedBlock.finalizer, positions, operation);
    const at = key => facts.routes.rows[key.position];
    const action = key => facts.actions.rows[key.position];
    const release = work => facts.releases.rows[work.step.position];
    const callee = index => names[operation(index).target?.value.position];
    const constructors = new Set();
    let handled = 0;
    for (const [i, start] of facts.starts.rows.entries()) {
        const site = start.site.value;
        const called = site.way && callee(site.operation.position);
        if (called === "constructor") {
            assert.equal(site.way.label, "completed", "unexpected exit from an empty map constructor");
            constructors.add(site.operation.position);
        }
        const answer = facts.answers.facts[i].value.route;
        if (!answer) {
            continue;
        }
        if (site.way?.label === "failed" && called === "retire" && at(answer).to.value.protect) {
            assert.equal(operation(at(answer).to.value.protect.position), protectedBlock);
            assert.deepEqual(at(answer).to.value.error, protectedBlock.handler.error);
            handled++;
        }
        const first = at(answer).first;
        if (!first) {
            continue;
        }
        const work = action(first).work.value;
        if (!work.step) {
            continue;
        }
        const target = name(release(work).place);
        if (site.write && (target === "pending" || target === "notifications")) {
            routes[target].push({ answer, store: site.write });
        } else if (site.way?.label === "completed" && target === "guard") {
            routes.unlocked.push({ answer });
        } else if (site.way?.label === "left" && site.operation.position === last) {
            routes.finish.push({ answer });
        } else if (site.way?.label === "failed") {
            const index = site.operation.position;
            if (index === notifications[0]) {
                routes.callback.push({ answer });
            }
            if (called === "lock") {
                routes.lock.push({ answer });
            }
            if (called === "retire") {
                routes.posts.push({ answer });
            }
        }
    }
    assert.equal(constructors.size, 2, "both empty maps must be constructed");
    assert.equal(handled, 1);
    return (which, failures) => {
        assert.ok(routes[which].length, "no proof " + which);
        return routes[which].map(({ answer, store }) => {
            const run = trial(which, failures);
            const visited = new Set();
            const route = at(answer);
            let id = route.first;
            let result = null;
            if (route.reason.value.error) {
                assert.deepEqual(route.to.value.error, route.reason.value.error);
                result = which;
            }
            while (id !== null) {
                assert.ok(!visited.has(id.position), "cycle in proof cleanup");
                visited.add(id.position);
                const step = action(id);
                const work = step.work.value;
                id = step.then;
                if (work.step) {
                    const row = release(work);
                    if (row.plain) {
                        continue;
                    }
                    const error = run.release(name(row.place));
                    if (error !== null) {
                        result = error;
                        id = at(step.failure.value.route).first;
                    }
                } else {
                    assert.deepEqual(work.write, store);
                    assert.deepEqual(work.value, operation(store.position).value);
                    run.install(name(work.place));
                }
            }
            return run.result(result);
        });
    };
}

export function compareBrokerExits(api, assembly, body) {
    compareBrokerIntervals(api, body);
    const instances = assembly.program.rows.instances.facts;
    const code = instances[body.id.value.position].code;
    const proof = proofRoutes(
        code,
        instances.map(row => row.name),
    );
    const selected = selectedRoutes(api, body);
    const outer = ["end notifications old", "end pending old"];
    function compare(which, events, failures = [], error = null) {
        const expected = { events, error };
        const left = proof(which, failures);
        const right = selected(which, failures);
        for (const trace of left) {
            assert.deepEqual(trace, expected, "proof " + which);
        }
        for (const trace of right) {
            assert.deepEqual(trace, expected, "selected " + which);
        }
        if (which === "callback") {
            // A failure leaving the finalizer replaces each incoming transfer.
            // Compare the one selected path with every checked continuation.
            assert.equal(left.length, 3);
            assert.equal(right.length, 1);
            for (const trace of left) {
                assert.deepEqual(trace, right[0]);
            }
        } else {
            assert.deepEqual(left, right, "all " + which + " contexts");
        }
    }
    // Each failure is named by its source. Either end may replace an
    // incoming error. The last end wins regardless of fault input order.
    function outerEnds(which, events, incoming) {
        const [notifications, pending] = events;
        compare(which, events, [], incoming);
        compare(which, events, [notifications], notifications);
        compare(which, events, [pending], pending);
        compare(which, events, [pending, notifications], pending);
    }
    outerEnds("lock", outer, "lock");
    compare("unlocked", ["unlock"]);
    compare("pending", ["end pending old", "install pending"]);
    compare("notifications", ["end notifications old", "install notifications"]);
    for (const which of ["pending", "notifications"]) {
        const old = "end " + which + " old";
        const notifications = which === "pending" ? "end notifications old" : "end notifications new";
        const events = [old, "install " + which, "unlock", notifications, "end pending new"];
        compare(which, events, [old], old);
        compare(which, events, [old, notifications], notifications);
        compare(which, events, [old, notifications, "end pending new"], "end pending new");
    }
    const after = ["end notifications new", "end pending new"];
    outerEnds("posts", after, "posts");
    outerEnds("callback", after, "callback");
    outerEnds("finish", after, null);
}
