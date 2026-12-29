import type { Adapter } from "../../tree/binding.js";

export function printEndpoint(lines: mut<string[]>, row: Adapter): void {
    const owner = "((LocalEndpoint)a0.Value!)";
    const lease = "a0.As<global::Tsonic.Runtime.LocalEndpoint.Lease>()";
    if (row.name === "io.standard") {
        lines.push("        return global::Tsonic.Runtime.LocalEndpoint.Standard(a0);");
    } else if (row.name === "io.close") {
        lines.push(`        ${owner}.Close();`);
    } else if (row.name === "io.acquire") {
        lines.push(`        return global::Tsonic.Runtime.Foreign.Create(${owner}.Acquire());`);
    } else if (row.name === "io.descriptor") {
        lines.push(`        return ${lease}.Descriptor();`);
    } else if (row.name === "io.file") {
        const tags = row.values.len() === 0 ? "" : `${row.values[0]}U, ${row.values[1]}U`;
        lines.push(`        return ${lease}.File(${tags});`);
    } else if (row.name === "io.adopt") {
        if (row.values.len() === 0) {
            lines.push("        return global::Tsonic.Runtime.LocalEndpoint.Adopt(a0);");
        } else {
            const socket = row.values[0];
            const file = row.values[1];
            lines.push(
                `        return global::Tsonic.Runtime.LocalEndpoint.Adopt(a0.Tag == ${socket}U ? a0.Data.a${socket} : a0.Data.a${file});`,
            );
        }
    } else {
        throw new Error("Missing endpoint projection");
    }
}
