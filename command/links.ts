import { rowCount, rowAt } from "@platform/list";
import { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Reader } from "../libraries/describe";
import { externals, linkMarker, linkFunction, linkValue, linkNeeds } from "../src/index";
import { RustOptions } from "../src/selection/options";

export function links(reader: Reader, program: Program, options: mut<RustOptions>, output: mut<Output>): void {
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        const row = program.attributes.at(i);
        if (!row.library) continue;
        const marker = reader.marker(row.marker);
        if (marker !== null) linkMarker(options, row.marker, marker.path, marker.derive);
    }
    const sites = externals(program);
    let seen = new Set<string>();
    for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
        const site = rowAt(sites, i);
        if (!seen.add(site.id)) continue;
        const link = reader.find(site.id);
        if (link === null) continue;
        if (link.conversions.count !== rowCount(site.inputs) + 1) {
            output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", "Wrong number of conversions for " + link.path);
            continue;
        }
        linkFunction(options, site.id, link.path);
        for (const value of link.conversions) linkValue(options, value);
        linkNeeds(options, link.error, link.waits);
    }
}
