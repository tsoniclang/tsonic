export function table(rows) {
    const widths = rows[0].map((_, i) => Math.max(...rows.map(row => String(row[i]).length)));
    return rows
        .map(row =>
            row
                .map((cell, i) => (i === 0 ? String(cell).padEnd(widths[i]) : String(cell).padStart(widths[i])))
                .join("  "),
        )
        .join("\n");
}

const results = ["agree", "differ"];
const groupOf = name => name.split("/")[0];
const time = ms => ms.toFixed(ms < 100 ? 1 : 0);

function grouped(rows) {
    const groups = Map.groupBy(rows, row => groupOf(row.name));
    return [...groups, ...(groups.size > 1 ? [["all", rows]] : [])];
}

export function counts(judged) {
    return table([
        ["group", ...results],
        ...grouped(judged).map(([group, rows]) => [
            group,
            ...results.map(result => rows.filter(row => row.result === result).length),
        ]),
    ]);
}

function costs(name, rows) {
    const sum = of => rows.reduce((total, { current }) => total + (of(current) ?? 0), 0);
    return [
        name,
        time(sum(row => row?.times?.check)),
        time(sum(row => row?.times?.emit)),
        sum(row => row?.output?.bytes),
    ];
}

export function costTable(judged, each) {
    const rows = each ? judged.map(row => costs(row.name, [row])) : [];
    return table([
        ["project", "check ms", "emit ms", "bytes"],
        ...rows,
        ...grouped(judged).map(([group, members]) => costs(group + " (" + members.length + ")", members)),
    ]);
}

const total = stages => Object.values(stages).reduce((sum, value) => sum + value, 0);

export function stageTable(rows) {
    const names = [...new Set(rows.flatMap(row => Object.keys(row.stages)))].sort((a, b) =>
        rows.reduce((sum, row) => sum + (row.stages[b] ?? 0) - (row.stages[a] ?? 0), 0),
    );
    const header = ["ms", ...rows.map((_, i) => "(" + (i + 1) + ")")];
    const lines = names.map(name => [name, ...rows.map(row => time(row.stages[name] ?? 0))]);
    const ends = [
        ["all", ...rows.map(row => time(total(row.stages)))],
        ["source KB", ...rows.map(row => Math.round(row.size / 1000))],
        ["ms per KB", ...rows.map(row => ((total(row.stages) / row.size) * 1000).toFixed(2))],
    ];
    return rows.map((row, i) => "(" + (i + 1) + ") " + row.name).join("\n") + "\n" + table([header, ...lines, ...ends]);
}

const least = 20,
    limit = 1.3;
const exponent = (last, before) => Math.log2(last / before);

// `series` has a name and the results for the size and its multiples. The exponent is that of the last doubling.
export function growthTable(series) {
    const rows = series.map(({ name, results: found }) => {
        const failed = found.find(row => row.stages === undefined);
        if (failed !== undefined) {
            return [name, "", "", "", "", "", failed.failed.slice(0, 80)];
        }
        const times = found.map(row => total(row.stages)),
            last = found.at(-1).stages,
            before = found.at(-2).stages;
        const grown = times.at(-1) >= least ? exponent(times.at(-1), times.at(-2)) : null;
        const stages = Object.keys(last)
            .filter(stage => last[stage] >= least && exponent(last[stage], before[stage] ?? 0.1) > limit)
            .sort((a, b) => last[b] - last[a])
            .map(
                stage =>
                    stage +
                    " " +
                    exponent(last[stage], before[stage] ?? 0.1).toFixed(1) +
                    " (" +
                    time(last[stage]) +
                    ")",
            );
        const kind = Object.keys(found.at(-1).outcome)[0];
        return [
            name,
            ...times.map(time),
            grown === null ? "-" : grown.toFixed(2) + (grown > limit ? " !" : ""),
            (kind === "accepted" ? "" : kind + " ") + stages.join(", "),
        ];
    });
    return table([["shape and size", "1x ms", "2x", "4x", "8x", "exponent", "stages that grow faster"], ...rows]);
}
