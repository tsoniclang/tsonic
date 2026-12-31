import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/mojo";
const { inlineDeclarations } = await import(
    new URL("../test/program/build.mjs", import.meta.resolve("@tsonic/host/build"))
);
const { describe } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));

function projectOf(text) {
    const project = api.createProject(false);
    api.limitSource(project, 16, 100000, 10000, 20);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 1000000, 128, 8000000);
    api.addModule(project, "app", "main.ts", Buffer.from(text));
    api.addRoot(project, "app", "main.ts");
    return project;
}

function emit(project, options, link) {
    const result = api.checkSource(project);
    assert.ok(result.assembly, JSON.stringify([result.issue, result.limit, result.diagnostics]));
    link?.(result.assembly.program, options);
    api.selectEntry(options, 0);
    return api.emitMojo(result.assembly, options);
}

for (const method of ["constructor", "save"]) {
    test("Mojo refuses the library marker on a " + method + " parameter", () => {
        const body = `import { attr } from "lang:attributes";
import { Body } from "web";
attr({${method}: {x: Body()}});
class Controller {
    constructor(x: string) {}
    save(this: mut<Controller>, x: string): void {}
}
export function run(): void { let c = new Controller("a"); c.save("b"); }`;
        const project = projectOf(body);
        api.mapModule(project, "app", "web", "lib", "web");
        describe(api, project, {
            instance: "lib",
            module: "web",
            native: "web",
            content: "1",
            items: [
                {
                    id: "web.Body",
                    name: "Body",
                    text: "export declare function Body(): void;",
                    facts: { markerSite: ["parameter"] },
                },
            ],
        });
        const { diagnostic, project: output } = emit(project, api.createOptions());
        assert.equal(output, null);
        assert.equal(diagnostic.code, "MOJO_ATTRIBUTE");
        assert.equal(diagnostic.site.start, body.indexOf("Body()"));
    });
}

test("a bound device method needs no provider and preserves each caller's scratch and location", () => {
    const project = projectOf(`import { each } from "./edge";
export function run(): void {
    each(x => { const a = x.pick<uint32>(1); const b = x.pick<uint32>(a); });
}`);
    const edge = `import { choose as chosen } from "./helper";
import { Copy } from "lang:capabilities";
import { comptime } from "lang:comptime";
export declare function each(f: (x: Lane) => void): void;
export declare class Lane implements Copy {
    readonly index: uint32;
    pick<T extends uint32 | int32>(value: T): T;
    shared<T, N extends comptime<uint32>>(): uint32;
}
export declare function observe(site: uint32): void;`;
    const helper = `import { Lane, observe } from "./edge";
export function choose<T extends uint32 | int32>(self: Lane, value: T, site: uint32): T {
    observe(self.shared<uint32, 4>());
    observe(site);
    return value;
}`;
    api.addModule(project, "app", "helper.ts", Buffer.from(helper));
    const pure = { fails: false, reenters: false, thread: "any", requires: "nothing" };
    const device = { ...pure, device: true, types: [{ takes: "any" }], receiver: {} };
    const declarations = [
        {
            name: "each",
            facts: {
                ...pure,
                thread: "program",
                inputs: [{ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }],
            },
        },
        { name: "Lane", facts: { category: "value", device: true } },
        {
            name: "Lane.pick",
            facts: { ...device, deviceBody: { reference: "chosen" }, devicePlace: true, inputs: [{ escapes: "no" }] },
        },
        { name: "Lane.shared", facts: { ...device, deviceRole: "shared", inputs: [] } },
        { name: "observe", facts: { ...pure, device: true, inputs: [{}] } },
    ];
    api.addModule(project, "app", "edge.ts", Buffer.from(inlineDeclarations(edge, declarations)));
    const options = api.createOptions();
    const { project: output, diagnostic } = emit(project, options, (program, links) => {
        const lane = api.externalClasses(program).find(site => site.name === "Lane");
        api.linkClass(links, lane.id, "gpu_test", "Lane");
        for (const site of api.externals(program)) {
            if (site.name === "each" || site.name === "observe" || site.name === "shared") {
                api.linkFunction(links, site.id, "gpu_test", site.name === "shared" ? "Lane" : "", site.name);
                api.linkNeeds(links, false);
            }
        }
    });
    assert.ok(output, JSON.stringify(diagnostic));
    const text = output.files.map(file => file.text).join("\n");
    const sites = [...text.matchAll(/\.shared\[UInt32, 4, (\d+)\]/g)].map(match => match[1]);
    assert.equal(new Set(sites).size, 2, text);
    assert.doesNotMatch(text, /\.pick\(/);
});
