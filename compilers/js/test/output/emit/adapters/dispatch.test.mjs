import assert from "node:assert/strict";
import test from "node:test";
import { moduleOf } from "../../../support/foreign.mjs";
import { compile, run, sandbox, write } from "../../../support/project.mjs";

test("an owned interface value invokes the actual supplier's drop exactly once", () => {
    const files = {
        ...moduleOf("events", [{ declaration: "tile(): void" }, { declaration: "unit(): void" }], "", "./record.js"),
        "main.ts": `
            import { tile, unit } from "./events.js";
            interface Shape { area(): int32; }
            class Tile implements Shape {
                area(): int32 { return 4; }
                @drop release(this: mut<Tile>): void { tile(); }
            }
            class Unit implements Shape {
                area(): int32 { return 1; }
                @drop release(this: mut<Unit>): void { unit(); }
            }
            function finish(s: owned<Shape>): void { s.area(); }
            export function main(): void { finish(new Tile()); finish(new Unit()); }
        `,
    };
    const cwd = sandbox(files);
    write(
        cwd,
        "record.js",
        `
        export function tile() { console.log("tile"); }
        export function unit() { console.log("unit"); }
    `,
    );
    compile(files, { cwd, settings: { autoImport: ["lang:all"] } });
    assert.equal(run(cwd, ["out/start.mjs"]).stdout, "tile\nunit\n");
});
