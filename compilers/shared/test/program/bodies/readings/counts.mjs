import assert from "node:assert/strict";
import { checkHomes } from "./homes.mjs";
import { checkAccess } from "./access.mjs";
import { checkNamedOutcomes } from "./outcomes.mjs";
import { checkCalls, checkRelations } from "../relations.mjs";

const sets = ["none", "all"];
const fields = [
    "empty",
    "ordered",
    "general",
    "replacements",
    "releases",
    "branching",
    "fallible",
    "branchingAndFallible",
    "straight",
];

function counts() {
    return Object.fromEntries(fields.map(key => [key, 0]));
}

export function totals() {
    return { selections: 0, host: 0, device: 0, none: counts(), all: counts() };
}

function add(target, next) {
    for (const field of fields) {
        assert.ok(Number.isSafeInteger(next[field]) && next[field] >= 0, field);
        target[field] += next[field];
    }
}

export function include(target, next) {
    target.selections += next.selections;
    target.host += next.host;
    target.device += next.device;
    for (const mode of sets) {
        add(target[mode], next[mode]);
    }
}

export function summary(total) {
    const result = {
        selections: total.selections,
        bodies: total.host + total.device,
        host: total.host,
        device: total.device,
    };
    for (const mode of sets) {
        const projection = total[mode];
        const denominator = projection.ordered + projection.general;
        result[mode] = { ...projection };
        if (denominator > 0) {
            result[mode].orderedPercent = (100 * projection.ordered) / denominator;
        }
    }
    return result;
}

// One set of stamps per checked project, a new set of reached pairs per
// selection. Two exports can legitimately reach the same function.
export function measure(api, assembly, library) {
    const entries = api.libraryEntries(assembly);
    assert.equal(entries !== null, library, "entry convention");
    const roots = library ? Array.from({ length: entries }, (_, index) => index) : [null];
    const stamps = new Set();
    const result = totals();
    for (const root of roots) {
        const seen = new Set();
        const selection = api.readingSelection(assembly, root);
        const rows = api.readings(assembly, selection);
        assert.ok(rows.length > 0, "empty selection");
        result.selections++;
        const hosts = new Map();
        const narrowed = (whole, part) => api.narrowedReading(assembly, whole, part);
        for (const { number, device, stamp, scopes, projections, proof } of rows) {
            const domain = device ? "device" : "host";
            const key = domain + "/" + number;
            assert.ok(!seen.has(key), "repeated body " + key);
            seen.add(key);
            assert.ok(!stamps.has(stamp), "reused body stamp " + stamp);
            stamps.add(stamp);
            const body = api.readingBody(selection, number, device);
            checkAccess(api, body, proof);
            checkHomes(api, body, proof);
            checkNamedOutcomes(api, body, proof);
            checkRelations(api, body, narrowed);
            if (!device && api.variantBody(body.id) === "Instance") {
                hosts.set(body.id.value.position, body);
            }
            result[domain]++;
            const { none, all } = projections;
            assert.equal(none.releases, 0, "storage omitted");
            assert.equal(none.replacements, all.replacements, "lost local replacement");
            for (const mode of sets) {
                const row = projections[mode];
                assert.equal(row.empty + row.ordered + row.general, scopes, "lexical scope coverage");
                assert.equal(
                    row.branching + row.fallible + row.branchingAndFallible + row.straight,
                    row.general,
                    "general plan evidence",
                );
                add(result[mode], row);
            }
        }
        hosts.forEach(body => checkCalls(api, body, hosts, narrowed));
    }
    return result;
}
