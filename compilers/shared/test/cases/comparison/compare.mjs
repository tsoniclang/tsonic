import { excerpt } from "../text.mjs";

const show = value => (value === undefined ? "nothing" : JSON.stringify(value));
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

export function kindOf(outcome) {
    return Object.keys(outcome)[0];
}

function placeOf(project, { module = project.roots[0], start, end, text = null, name = null }) {
    return [module, start, end, text === null ? null : [text.at, text.start, text.end], name];
}

function shown(project, row) {
    if (row === undefined) {
        return "nothing";
    }
    const [instance, module] = row.module ?? project.roots[0];
    const text =
        [...project.modules, ...(project.libraries ?? [])].find(
            unit => unit.instance === instance && unit.module === module,
        )?.text ?? "";
    return (
        row.code +
        " at " +
        row.start +
        "-" +
        row.end +
        " " +
        show(excerpt(text, row.start, row.end)) +
        (row.text === undefined ? "" : " with " + show(row.text))
    );
}

function compareDiagnostic(project, expected, found, position) {
    const at = "diagnostic " + (position + 1) + ": ";
    if (
        expected === undefined ||
        found === undefined ||
        expected.code !== found.code ||
        !same(placeOf(project, expected), placeOf(project, found))
    ) {
        return [at + shown(project, expected) + " expected, " + shown(project, found) + " found"];
    }
    const differences = [];
    const wanted = (expected.related ?? []).map(row => placeOf(project, row)),
        related = found.related.map(row => placeOf(project, row));
    if (!same(wanted, related)) {
        differences.push(at + "related " + show(wanted) + " expected, " + show(related) + " found");
    }
    const calls = (expected.applications ?? []).map(row => placeOf(project, row)),
        ways = (found.applications ?? []).map(row => placeOf(project, row));
    if (!same(calls, ways)) {
        differences.push(at + "applications " + show(calls) + " expected, " + show(ways) + " found");
    }
    for (const detail of ["expected", "actual", "expectedSource", "actualSource", "spelling", "production", "reason"]) {
        if (expected[detail] !== undefined && !same(expected[detail], found[detail])) {
            differences.push(
                at + detail + " " + show(expected[detail]) + " expected, " + show(found[detail]) + " found",
            );
        }
    }
    return differences;
}

function summary(project, outcome) {
    return outcome.refused === undefined
        ? show(outcome)
        : "refused with " + outcome.refused.map(row => shown(project, row)).join(", ");
}

// The differences between what a case expects and an outcome, as texts.
export function compare(project, content, outcome) {
    const kind = kindOf(outcome),
        expected = content[kind];
    if (expected === undefined) {
        const wanted = ["accepted", "refused", "limited", "invalid"].find(name => content[name] !== undefined);
        return [summary(project, { [wanted]: content[wanted] }) + " expected, " + summary(project, outcome) + " found"];
    }
    if (kind === "refused") {
        const length = Math.max(expected.length, outcome.refused.length);
        return Array.from({ length }, (_, i) => compareDiagnostic(project, expected[i], outcome.refused[i], i)).flat();
    }
    if (kind === "accepted") {
        return expected === true || same(expected, outcome.accepted)
            ? []
            : ["exports " + show(expected) + " expected, " + show(outcome.accepted) + " found"];
    }
    const names = kind === "invalid" ? ["code", "field", "instance", "module", "path", "item"] : Object.keys(expected);
    return names
        .filter(name => !same(expected[name] ?? null, outcome[kind][name] ?? null))
        .map(
            name =>
                kind +
                " " +
                name +
                " " +
                show(expected[name] ?? null) +
                " expected, " +
                show(outcome[kind][name] ?? null) +
                " found",
        );
}

export function compareCalls(expected, found, target) {
    if (!Array.isArray(found) || found.length !== expected.length) {
        return [expected.length + " call results expected, found " + (found?.length ?? "none")];
    }
    return expected.flatMap(({ call, with: inputs = [], gives, throws, js }, i) => {
        const common = gives !== undefined ? { gives } : throws !== undefined ? { throws } : {};
        const wanted = target === "js" && js !== undefined ? js : common;
        return same(wanted, found[i])
            ? []
            : [
                  "call " +
                      (i + 1) +
                      " " +
                      call +
                      "(" +
                      inputs.map(show).join(", ") +
                      ") " +
                      show(wanted) +
                      " expected, " +
                      show(found[i]) +
                      " found",
              ];
    });
}
