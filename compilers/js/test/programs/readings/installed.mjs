import assert from "node:assert/strict";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { described, installedSources, step } from "../../../build/first-command.mjs";
import { accepted, collect, emitted, position, prepared, providers } from "../../../build/project.mjs";
import { libraryLinks } from "../../../command/reader.mjs";

// The JS executor normally uses the host event loop. For the installed
// broker reading supply just the four interfaces of the native wait set.
// No test module replaces a common type, container, driver or end hook.
const services = new Map([
    [
        "platform:io",
        `
import { Copy } from "lang:capabilities";
export class Endpoint implements Copy {
    readonly fd: int32;
    constructor(fd: int32) { this.fd = fd; }
}
export class Lease {
    readonly port: Endpoint;
    constructor(port: Endpoint) { this.port = port; }
}
export function standard(fd: int32): Endpoint { return new Endpoint(fd); }
export function acquire(port: Endpoint): Lease { return new Lease(port); }
export function descriptor(lease: Lease): int32 { return lease.port.fd; }
export function same(left: Endpoint, right: Endpoint): boolean { return left.fd === right.fd; }
export function close(port: Endpoint): void {}
export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null { return 0; }
export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null { return data.len(); }
`,
    ],
    ["platform:clock", "export function now(real: boolean): int64 { return 0; }"],
    [
        "platform:worker_threads/native",
        `
import { Endpoint } from "platform:io";
export function channelPair(): Endpoint[2] { return [new Endpoint(3), new Endpoint(4)]; }
`,
    ],
    [
        "platform:descriptor",
        `
export function waitReady(fds: Slice<int32>, writing: Slice<boolean>, milliseconds: int32): uint32[] { return []; }
`,
    ],
]);

export async function installedBroker(api) {
    const common = "@tsonic/common";
    const root = dirname(fileURLToPath(import.meta.resolve("@tsonic/common/tsonic.json")));
    const { source, library, requests } = installedSources(new Map([[common, root]]));
    function service(instance, specifier) {
        const row = library(instance, specifier);
        const text = services.get(specifier);
        if (row !== null || text === undefined) {
            return row;
        }
        return {
            instance: "@tsonic/platform-js",
            module: specifier.slice("platform:".length) + ".ts",
            bytes: Buffer.from(text),
            named: null,
        };
    }
    service.drivers = library.drivers;
    const path = "executor/broker.ts";
    const broker = source(common, path);
    let uses = [],
        modules = [];
    const input = await collect(api, false, [broker], {
        source,
        library: service,
        slots: api.javaScriptSlots(),
        others(project, rows) {
            uses = requests(rows);
            modules = described(api, project, uses);
        },
    });
    const assembly = accepted(api, input);
    const choices = api.createChoices();
    api.selectName(choices, position(api, assembly, common, path), "shutdown");
    const request = prepared(api, assembly, choices);
    const options = api.createOptions(false);
    const sites = providers(api, request).map(site => ({ ...site, module: site.source }));
    const folder = fileURLToPath(new URL("../../../dist/compiler/", import.meta.url));
    for (const row of libraryLinks(folder, uses, sites, modules)) {
        step(api, options, row);
    }
    const output = emitted(api, request, options);
    assert.ok(output.exports.some(row => row.name === "shutdown"));
    return output;
}
