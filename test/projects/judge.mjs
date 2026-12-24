// Compares what two compilers do with one project. `released` and `current` are results of the worker.
const show = value => { const text = JSON.stringify(value) ?? "nothing"; return text.length > 300 ? text.slice(0, 300) + "…" : text; };
const place = ({ module, start, end }) => [module, start, end];

// What has to be the same, from the first question to the last. Without `places` it is enough that both refuse.
function facts({ outcome, refused, exports, runs }, places) {
    const kind = Object.keys(outcome)[0], value = outcome[kind];
    if (kind === "refused" && !places) return { kind };
    if (kind === "refused") return { kind, findings: value.map(row => [row.code, place(row), row.related.map(place)]) };
    if (kind === "limited") return { kind, limit: value.dimension };
    if (kind === "invalid") return { kind, issue: [value.code, value.field] };
    if (refused !== undefined) return { kind, output: refused };
    return { kind, output: "made", exports, runs };
}

const described = facts => facts.kind + (facts.findings === undefined ? "" : " with " + show(facts.findings));

function difference(one, other) {
    for (const name of new Set([...Object.keys(one), ...Object.keys(other)])) {
        if (name === "findings" || name === "runs") {
            const length = Math.max(one[name]?.length ?? 0, other[name]?.length ?? 0);
            for (let i = 0; i < length; i += 1) {
                const was = one[name]?.[i], is = other[name]?.[i];
                if (JSON.stringify(was) !== JSON.stringify(is)) return (name === "runs" ? "run " : "finding ") + (i + 1) + ": " + show(was) + " was, " + show(is) + " is";
            }
        } else if (name === "kind" && one.kind !== other.kind) return described(one) + " was, " + described(other) + " is";
        else if (JSON.stringify(one[name]) !== JSON.stringify(other[name])) return name + ": " + show(one[name]) + " was, " + show(other[name]) + " is";
    }
    return null;
}

// `result` is "agree", "intended", "differ", "not comparable" or "no reference". `listed` is the entry of the project, or null.
export function judge(released, current, listed, places = true) {
    if (current.failed !== undefined) return { result: "differ", text: current.failed };
    if (released.unknown) return { result: "no reference", text: null };
    const error = listed?.error ?? null;
    if (released.failed !== undefined) {
        if (error === null || !released.failed.includes(error)) return { result: "not comparable", text: released.failed };
        return { result: "intended", text: listed.reason };
    }
    const text = difference(facts(released, places), facts(current, places));
    if (text === null) return { result: "agree", text: listed === null ? null : "agrees and is still listed as intended" };
    return listed === null || error !== null ? { result: "differ", text } : { result: "intended", text: listed.reason };
}
