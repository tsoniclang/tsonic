// Run against an extracted release inventory. Never install by package name.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { machine, suffix } from "./program.mjs";

const [directory, target] = process.argv.slice(2);
assert.ok(directory && ["rust", "csharp"].includes(target));
const archives = resolve(directory);
const folder = mkdtempSync(join(archives, "../starter-"));
const version = JSON.parse(readFileSync(new URL("package.json", import.meta.url))).version;
const names = ["tsonic", "tsonic-" + target, "tsonic-" + target + "-" + suffix(machine()),
    "tsonic-node-" + target, "tsonic-globals-" + target, "tsonic-memory"];
writeFileSync(join(folder,"package.json"), JSON.stringify({name:"app", private:true}));
const cache = join(folder,".npm");
mkdirSync(cache);
const run = (file,...args) => execFileSync(file,args,{cwd:folder,encoding:"utf8",
    env:{...process.env,npm_config_cache:cache,npm_config_update_notifier:"false",npm_config_offline:"true",npm_config_ignore_scripts:"true"}});
run("npm","install","--offline","--ignore-scripts","--no-fund","--no-audit",
    ...names.map(name => join(archives,name + "-" + version + ".tgz")));
const first = run("npx","--offline","tsonic","new",target);
const text = path => readFileSync(join(folder,path),"utf8");
assert.deepEqual(JSON.parse(text("tsonic.json")),{main:"src/main.ts",targets:[target]});
assert.ok(text("src/main.ts").includes("export function main()"));
assert.equal(JSON.parse(text("tsconfig.json")).compilerOptions.moduleSuffixes[0],"." + target);
assert.ok(first.includes(target === "rust" ? "cargo build --release" : "dotnet build -c Release"));
assert.equal(run("npx","--offline","tsonic","--version").trim(),"tsonic " + version);
console.log(folder);
