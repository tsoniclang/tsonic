import { hostCatalogue } from "./catalogue.mjs";
import { parseSources, readImportGraph } from "./import-graph.mjs";
import { createInspectionDeps, inspectHost } from "./inspect.mjs";

process.once("message", request => {
  const result = check(request);
  process.send(result, error => {
    if (error) throw error;
    process.disconnect();
  });
});

function check(request) {
  switch (request.kind) {
    case "graph":
      return readImportGraph(parseSources(request.files), request.files);
    case "inspect":
      return inspectHost(createInspectionDeps(request.quarantineRoots), {
        root: request.root, files: request.files, catalogue: hostCatalogue,
        loadedFiles: [], configurations: request.configurations,
      });
    default:
      throw new Error("Unknown isolated source check.");
  }
}
