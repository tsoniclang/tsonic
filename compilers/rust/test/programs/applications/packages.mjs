import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as api from "@tsonic/rust";
import { runtime } from "../../support/build.mjs";

const libraries = new URL("../../../../../libs/", import.meta.url);
const platform = new URL("platform/rust/", libraries);
const packages = new Map([
    ["common", new URL("common/src/", libraries)],
    ["platform", new URL("src/", platform)],
]);

const allocation = "allocation#Allocation";
const methods = ["header", "value", "take", "release"];

function allocationModule(project, request, options) {
    const path = "native/allocation.rs";
    const text = readFileSync(new URL(path, packages.get("platform")), "utf8");
    api.mapModule(project, request.instance, request.specifier, "native", path);
    api.describeModule(project, "native", path, path, text);
    api.declareBinding(project, allocation, null, "Allocation", "class", 0);
    api.declareBinding(project, allocation + ".new", "Allocation", "constructor", "constructor", 2);
    const type = "platform_rust::allocation::Allocation";
    api.linkClass(options, allocation, type);
    api.linkTrait(options, allocation, "core::marker::Copy");
    api.linkTrait(options, allocation, "core::cmp::PartialEq");
    api.linkFunction(options, allocation + ".new", type + "::new");
    for (const conversion of ["direct", "direct", "direct"]) {
        api.linkValue(options, conversion);
    }
    api.linkNeeds(options, "io", null, null, "safe");
    for (const name of methods) {
        api.declareBinding(project, allocation + "." + name, "Allocation", name, "method", 0);
        api.linkFunction(options, allocation + "." + name, type + "::" + name);
        api.linkValue(options, "&");
        api.linkValue(options, name === "value" || name === "header" ? "borrow" : "direct");
        api.linkNeeds(options, "none", null, null, "unsafe");
    }
}

function addSource(project, added, request) {
    let { instance, path } = request;
    if (path === null) {
        const [prefix, name] = request.specifier.split(":");
        assert.ok(packages.has(prefix), request.specifier);
        instance = prefix;
        path = name + ".ts";
        api.mapModule(project, request.instance, request.specifier, instance, path);
    }
    const key = instance + ":" + path;
    if (!added.has(key)) {
        added.add(key);
        const bytes = readFileSync(new URL(path, packages.get(instance)));
        api.addModule(project, instance, path, bytes);
    }
}

export function collect(project, options) {
    const added = new Set();
    for (;;) {
        const { state, rows } = api.wantedModules(project);
        if (state !== "open") {
            return false;
        }
        const sources = rows.filter(request => !request.specifier.endsWith(".rs"));
        if (sources.length > 0) {
            for (const request of sources) {
                addSource(project, added, request);
            }
            continue;
        }
        let needsPlatform = false;
        for (const request of rows) {
            if (request.instance === "platform" && request.specifier === "./native/allocation.rs") {
                allocationModule(project, request, options);
                needsPlatform = true;
            } else {
                assert.equal(request.instance, "app");
                assert.equal(request.specifier, "./print.rs");
            }
        }
        return needsPlatform;
    }
}

export function stagePlatform(folder) {
    const crate = join(folder, "platform");
    mkdirSync(crate);
    const manifest = readFileSync(new URL("Cargo.toml", platform), "utf8");
    const installed = '"node_modules/@tsonic/rust/runtime"';
    assert.ok(manifest.includes(installed));
    writeFileSync(
        join(crate, "Cargo.toml"),
        manifest.replace(installed, () => JSON.stringify(runtime)),
    );
    cpSync(new URL("src/native/", platform), join(crate, "src/native"), { recursive: true });
    appendFileSync(join(folder, "Cargo.toml"), '\n[dependencies.platform_rust]\npath = "platform"\n');
}
