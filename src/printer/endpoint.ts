import type { Adapter } from "../tree/binding.js";

export function printEndpoint(lines: mut<string[]>, row: Adapter): void {
    const owner = "((LocalEndpoint)a0.Value!)";
    const lease = "a0.As<LocalEndpoint.Lease>()";
    if (row.name === "io.standard") lines.add("        return LocalEndpoint.Standard(a0);");
    else if (row.name === "io.ready") {
        lines.add(`        return Loop.Current.Events.Ready(${owner}, a1, static () => new InstalledWait());`);
    } else if (row.name === "io.reference") lines.add(`        ${owner}.Reference(a1);`);
    else if (row.name === "io.close") lines.add(`        ${owner}.Close();`);
    else if (row.name === "io.acquire") lines.add(`        return Foreign.Create(${owner}.Acquire());`);
    else if (row.name === "io.descriptor") lines.add(`        return ${lease}.Descriptor();`);
    else if (row.name === "io.file") {
        const tags = row.values.count === 0 ? "" : `${row.values[0]}U, ${row.values[1]}U`;
        lines.add(`        return ${lease}.File(${tags});`);
    } else if (row.name === "io.adopt") {
        if (row.values.count === 0) lines.add("        return LocalEndpoint.Adopt(a0);");
        else {
            const socket = row.values[0];
            const file = row.values[1];
            lines.add(`        return LocalEndpoint.Adopt(a0.Tag == ${socket}U ? a0.Data.a${socket} : a0.Data.a${file});`);
        }
    } else throw new Error("Missing endpoint projection");
}
