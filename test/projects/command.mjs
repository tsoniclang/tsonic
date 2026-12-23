// A project from the arguments and the files of the command of a backend.
import { namesOf } from "../../bootstrap/statements.mjs";
import { limits } from "../cases/read.mjs";
import { providerOf } from "./providers.mjs";

const instance = "project";
const bytesOf = content => typeof content === "string" ? Buffer.from(content) : Buffer.from(content.base64, "base64");

function parse(words) {
    const options = { worker: false, diagnostics: "200", contracts: null, providers: null, library: false, exports: [], paths: [] };
    for (let i = 0; i < words.length; i += 1) {
        const word = words[i];
        if (word === "--worker") options.worker = true;
        else if (word === "--export") options.exports.push(words[i += 1]);
        else if (word === "--app" || word === "--library") options.library = word === "--library";
        else if (word === "--out") i += 1;
        else if (word.startsWith("--")) options[word.slice(2)] = words[i += 1];
        else options.paths.push(word);
    }
    return options;
}

// `files` has the content of each file by its path. A file that is not there gives null: the command would not start.
export function projectOfCommand(words, files) {
    const { worker, diagnostics, contracts, providers, library, exports, paths } = parse(words);
    if (paths.some(path => files[path] === undefined)) return null;
    const rows = name => name === null ? {} : JSON.parse(bytesOf(files[name]).toString());
    const declared = new Map((rows(contracts).modules ?? []).map(row => [row.source, namesOf(row)]));
    return {
        modules: paths.map(path => ({ instance, module: path, logical: path, path, bytes: bytesOf(files[path]), ...declared.get(path) })),
        roots: [[instance, paths[0]]], library, maps: [], prelude: true, limits: { ...limits, diagnostics: Number(diagnostics) },
        exports, worker, providers: (rows(providers).bindings ?? []).map(providerOf),
    };
}
