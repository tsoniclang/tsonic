import { readFileSync } from "node:fs";

const libraries = new URL("../../../libs/", import.meta.url);
const platform = new URL("platform/rust/src/", libraries);

export function diagnostics(api, project) {
    api.nativeEnding(project, ".rs");
    const path = "native/diagnostics.rs";
    api.addModule(project, "platform", "diagnostics.ts", readFileSync(new URL("diagnostics.ts", platform)));
    api.mapModule(project, "platform", "./" + path, "native", path);
    api.addDriver(project, "host", "platform", "diagnostics.ts", "raise");
    api.describeModule(project, "native", path, path, readFileSync(new URL(path, platform), "utf8"));
    api.declareBinding(project, "host.Fault", null, "Fault", "class", 0);
    for (const name of ["kind", "code", "name"]) {
        api.declareBinding(project, "host.Fault." + name, "Fault", name, "method", 0);
    }
    for (const name of ["fault", "damaged", "stack"]) {
        api.declareBinding(project, "host." + name, null, name, "function", name === "stack" ? 0 : 1);
    }
}

export function readerDependencies(api, project, instance) {
    api.mapModule(project, instance, "platform:diagnostics", "platform", "diagnostics.ts");
    for (const unit of ["utf8", "utf16", "units"]) {
        const path = "text/" + unit + ".ts";
        api.addModule(project, "common", path, readFileSync(new URL("common/src/" + path, libraries)));
    }
    api.mapModule(project, instance, "common:text/utf8", "common", "text/utf8.ts");
    diagnostics(api, project);
}
