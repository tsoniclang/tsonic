import assert from "node:assert/strict";
import { checkReadingSizes } from "../../../../../tests/programs/comparisons/reading-sizes.mjs";
import { compileReading, loadReading } from "./emit.mjs";
import { installedBroker } from "./installed.mjs";
import { readingSizes } from "./sizes.mjs";
import { names } from "./sources.mjs";

const checks = [
    null,
    sum => {
        assert.equal(sum([3, -2, 0, 4]), 7);
        assert.equal(sum([2147483647, 1]), -2147483648);
    },
    run => {
        assert.equal(run(3, 4), 7);
        assert.throws(() => run(-1, -1), /load/);
        assert.throws(() => run(3, -1), /parse/);
        assert.throws(() => run(2, -1), /close/);
        assert.throws(() => run(2, 1), /close/);
    },
    processFile => {
        assert.equal(processFile("ok"), undefined);
        for (const failure of ["open", "read", "check", "write", "close"]) {
            assert.throws(() => processFile(failure === "open" ? "" : failure), { message: failure });
        }
    },
    shutdown => assert.equal(shutdown(), undefined),
    accumulate => assert.equal(accumulate(), 15),
    direction =>
        assert.deepEqual(
            [-1, 1, 0].map(n => direction(n)),
            ["left", "right", "stay"],
        ),
    remainder => {
        assert.deepEqual(remainder([4, 5, 6]), [5, 6]);
        assert.throws(() => remainder([0, 5]), /first/);
    },
    extend => {
        const xs = [1, 2];
        assert.deepEqual(extend(xs, 4), [1, 2, 4]);
        assert.deepEqual(xs, [1, 2]);
    },
    async sumReadings => {
        assert.equal(await sumReadings(0), 0);
        assert.equal(await sumReadings(3), 6);
    },
    positives => assert.deepEqual([...positives([1, -2, 0, 3])], [1, 3]),
    visit => {
        assert.equal(visit(3), 3);
        assert.throws(() => visit(2), /close/);
    },
    change => {
        assert.equal(change(3, 4), 4);
        assert.throws(() => change(3, -1), /load/);
        assert.throws(() => change(2, -1), /close/);
        assert.throws(() => change(2, 4), /close/);
        assert.throws(() => change(3, 2), /close/);
    },
    choose => {
        assert.equal(choose(7), 7);
        assert.equal(choose(-5), -1);
    },
    async f => assert.equal(await f(), 4),
];

// One compilation per source, shared by execution and measurement. Collect
// failures across readings so an early rejection cannot hide a later one.
export async function checkReadings(api, observe = () => {}) {
    const rows = [],
        failures = [];
    for (let number = 1; number <= 14; number++) {
        try {
            const project = await compileReading(api, number);
            observe(number, project);
            try {
                rows.push(...readingSizes(number, project));
            } catch (error) {
                failures.push(error);
            }
            const fn = await loadReading(number, project);
            await checks[number](fn);
        } catch (error) {
            failures.push(new Error(number + " " + names[number] + " " + error.message, { cause: error }));
        }
    }
    try {
        const installed = await installedBroker(api);
        rows.push(...readingSizes(4, installed));
        const shutdown = await loadReading(4, installed);
        await checks[4](shutdown);
    } catch (error) {
        failures.push(new Error("4 installed broker " + error.message, { cause: error }));
    }
    try {
        checkReadingSizes("js", rows, row => console.log(row.span, row.lines, row.bytes, row.charged, row.factor));
    } catch (error) {
        failures.push(error);
    }
    if (failures.length) {
        throw new AggregateError(failures, "JavaScript typed body readings");
    }
}
