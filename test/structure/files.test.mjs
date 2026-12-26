import { test } from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {join} from "node:path";

test("handwritten files and folder limits", () => {
    function visit(dir) {
        const units = new Set();
        for (const entry of readdirSync(dir,{withFileTypes:true})) {
            if (dir === "." && (entry.name.startsWith(".") || ["out","bin","obj","node_modules","dist"].includes(entry.name))) continue;
            const path = join(dir,entry.name);
            if (entry.isDirectory()) { visit(path); continue; }
            assert.notEqual(dir,"test",path);
            // This repository is a backend. It has no library entry exemptions.
            units.add(entry.name.replace(/\.(rules\.json|ts|cs|mjs)$/,""));
            if (!/\.(ts|cs|mjs|md|json)$/.test(path) || path==="package-lock.json") continue;
            const text = readFileSync(path,"utf8");
            assert.ok(text.trimEnd().split("\n").length <= 600,path);
        }
        assert.ok(units.size<=20,dir+" has "+units.size+" units");
    }
    visit(".");
});
