import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkTargetFiles } from "./target-files.mjs";

const root = resolve(import.meta.dirname, "../..");
const compiler = process.env.TSONIC_ROOT ?? join(root, "../tsonic");
const moduleFile = join(compiler, "test/architecture/native-files.mjs");
const { checkNativeFiles } = await import(pathToFileURL(moduleFile).href);

const approved = [
    ["platform-csharp/src/native/SocketCalls.cs", 18, "49b012596b377874f53081d82f0f3b97a8f1abb88a74c417849fe4d6ee8238af",
        "Claude and Ada, 28 December 2026, 260 and A-2468. Platform C# LLD §3. Two address constructors, two membership options and the typed socket error."],
    ["platform-js/src/native/allocation.js", 36, "562cb345c3d8083a313b43c4bedc5b90e401d56ca19a778835b53941f37c4d63",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-js/src/native/buckets.js", 9, "6aa96a371d3b5560c6ae197944340209b9038264886fe925856c369d95ea148b",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-js/src/native/diagnostics.js", 66, "b1df89386473acdddff4e44ad59136f4f0a5e5e9cde9d538dc6a39f5d77f8cd5",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-js/src/native/interop.js", 7, "e655f91dddf3930a41ad9f637de62007604a4976478a42f30afe064350f2591b",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-js/src/native/pattern.js", 48, "32fc19f52fe1f828a621d55d9f05da3f0b2203027db8bd802ead304b812363d0",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-js/src/native/text.js", 10, "536b04f1cc95bd88b1bed6ddca2f021e5055eef3dc51196add78d74d1f3bef7f",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-js/src/native/words.js", 7, "2972d339bd4bcc13eb2c68880639cd04020c94d53bddac85627e6164964faa38",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary."],
    ["platform-rust/src/native/native.rs", 61, "6aafb971d51594462df9808158eae47df34665f64fd5a4376c75e63b23b550d5",
        "Owner approval 2026-12-28, platform-rust LLD §S4.2 and child-service.md. Signal handler, install, Previous, restore and the prepare hook for setsid and dup2."],
];
// Frozen unapproved source. Retire a row with its file. Never add rows here.
const remaining = [
    ["gpu/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["gpu/src/atomics.mojo", 62, "1b112f83863f62e6986eb1fef151a2de1c59688054bb35b145d79026741fb7a4"],
    ["gpu/src/cooperate.mojo", 125, "a2e272069bf0920d38f50bd51a38e4be7a0eae86a94467e429fd5f169c1de94a"],
    ["gpu/src/device.mojo", 318, "572ed64a86851857759505163a368908852e8a6724c75b0d464ffbab0dafb5b8"],
    ["gpu/src/math.mojo", 129, "b4a07037f6663f5b5b317f5099ea1fa99954ff88bcf10d7a2fe0462d53599fef"],
    ["gpu/src/memory.mojo", 484, "8cf309e595a7ad46e3c6d2e7b72c9449ad76bfaa53757868f063d43a0c65150a"],
    ["gpu/src/schedule.mojo", 171, "5ec1f1a586a121c2475b790780b19152af17d5d2eed4ddd321b21fedd2221308"],
    ["gpu/src/transfer.mojo", 170, "087173cd8355cd36fada1c31dfad304f5f931df51fd3ec144194b9602c2ca636"],
    ["gpu/test/cost/checked.mojo", 407, "495bc045a1d0c32cd622ef9516fa6ba7c0b1eb827040899a7e6fa60a1d8b10c2"],
    ["gpu/test/native/kernel.mojo", 186, "5686b13c4bbb394dcac5e7471b5b54c98c45208f61e54bff2e8da4f45d543811"],
    ["gpu/test/native/waves.mojo", 95, "d30286cf72db9858a1fcb968817fe06437e7aef49fc3b7a1b5e7d83f2fa6970a"],
    ["json/test/cost/json.cs", 51, "7a811fd9e6a4c2f90a2671332a5868d0cb4e7f32f17291f1185aa8147643ebab"],
    ["json/test/cost/json.mojo", 126, "90afa04040fa7afaf52a9371e4fa74dfe2eb143be4317a4e3bf840ba69216ac4"],
    ["json/test/cost/json.rs", 56, "ed0f4fab5fcfbe0f3d4ad49969b6c4e26814e8c0f16b951b3857ff2c042c8011"],
    ["memory/test/cost/memory.cs", 33, "879a0a4c2bf1f32e16fe65599ae9a29013bcde083f02ff2f271d74deaab86c5f"],
    ["memory/test/cost/memory.mojo", 40, "1bcf5093e2522a50b09db9f11c4184075514a2c1e80db070d67d420047884b11"],
    ["memory/test/cost/memory.rs", 42, "2bc52f3c1e6abeb1a038b0993292db765c215fbbdb033eb553885caa3b733956"],
    ["memory/test/native/Probe.cs", 83, "ae53a6d01c2f16b37d31a3bf3111b1d1d5b5fbb750d70a15580f108bcb1e1a17"],
    ["memory/test/native/probe.rs", 18, "673350b3c2c111a3043a836d2d621dc556223a3b48f2a5366c10ffe524273485"],
    ["pointers/test/cost/pointers.cs", 59, "e944d53eeb1ea025d168ba528435d21fbef06383607862385aa0a891ebe1e4f0"],
    ["pointers/test/cost/pointers.mojo", 77, "cc696f538c06420b0da786d35e58fb073f106e1850efc3eba28de9ea236205c8"],
    ["pointers/test/cost/pointers.rs", 47, "9cdd7d836b21260008cf863f602d683756200afcc50ae83347c8391e3cb3bf8c"],
    ["pointers/test/native/Probe.cs", 138, "f915be23d1f403069fb90426d115b6fa1773ab97e54961779fc9d7f01489368d"],
    ["pointers/test/native/probe.rs", 42, "5b930ca09f8c6d850276bb59d619430675f86f18fa0176557cc2f9c87425e565"],
    ["simd/test/control.mojo", 71, "4b177dc46caab8bf1c059f2b647f207c4a2f84b6b8cbed96d6c46b84be5794dc"],
    ["simd/test/control.rs", 73, "7001c44332c2b748493c35d8a4faad68919714c4d624c40307847f3e50a6aa30"],
    ["simd/test/native/Probe.cs", 173, "cfcad45eb681da6a3896e527bb26e170cba5a131f169e6941f9eb77d2dd3a3e9"],
    ["simd/test/native/Speed.cs", 152, "0c572981b5af1538b0fa9817fba2d6c86e5de621ab4d79728ab260ed6e3b2d8c"],
    ["simd/test/native/probe.rs", 46, "3206b98782039583ed0296aa08f6de77c72f6d7616208efdea6ff15640b6a54b"],
];

// LLD 16. Each row names a path, core team decision, measurements and shared tests.
checkTargetFiles(root, [
    {
        path: "common/src/hash/wide.js.ts",
        decision: "Core 2026-12-28 A-2505 and Claude 263. Pair 32-bit halves inside SHA-384 and SHA-512 compression only.",
        measurements: "LLD-crypto §6. On 64 million bytes the portable wide rounds took 24199.092 and 23789.480 ms against 2435.866 ms for SHA-256.",
        tests: "test/contracts/common/hash.ts with split updates, copy, repeated digest and nonzero windows for both widths"
    },
    {
        path: "common/src/hash/engine.csharp.ts",
        decision: "Core 2026-12-28 A-2498 and Claude 304. Private transferable IncrementalHash state behind Mutex.",
        measurements: "LLD-crypto §6. SHA-256 on 64,000,000 bytes took 952.059 ms through common Engine and 38.199 ms directly.",
        tests: "test/contracts/common/hash.ts including independent suffixes, repeated snapshots and an invalid name"
    },
    ...["digest", "mac", "derive"].map(operation => ({
        path: `common/src/hash/${operation}.csharp.ts`,
        decision: "Core 2026-12-28 A-2493 and Claude 287. Static CLR operations for complete inputs only.",
        measurements: "SHA256, 64,000,000 bytes. Common 952.059 ms and direct HashData 38.199 ms. LLD-crypto §6.",
        tests: "test/contracts/common/hash.ts and the C# five-algorithm comparison"
    })),
    ...["js"].flatMap(target => ["digest", "mac", "derive"].map(module => ({
        path: `common/src/hash/${module}.${target}.ts`,
        decision: "Core 2026-12-28 A-2493. Use the host for whole inputs and keep reusable state common.",
        measurements: "LLD-crypto §9. Node 26.13.1 SHA-256, 64,000,000 bytes. Common 2052.725 ms, selected 59.763 ms with slice conversion.",
        tests: "test/contracts/common/hash.ts"
    }))),
    ...["js", "csharp"].map(target => ({
        path: `common/src/hash/equal.${target}.ts`,
        decision: "Core 2026-12-28 A-2483 and Claude 282. Select the host byte comparison independently of Engine.",
        measurements: "One named re-export of equal and zero bodies. LLD-crypto §7.",
        tests: "test/contracts/common/hash.ts"
    })),
    ...["rust", "mojo"].map(target => ({
        path: `common/src/tasks.${target}.ts`,
        decision: "Core 2026-12-28 A-2449. Select the ordinary loop for microtask and uncaught.",
        measurements: "Two named re-exports, four functions, zero bodies and no additional queue.",
        tests: "Part 9 suspension traces, registration failure and microtask order."
    }))
]);
// The inventory checks exact bytes and review decisions. Check placement
// and reachability independently, including files not yet on that list.
function platformSources(folder, headers, bodies) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) platformSources(path, headers, bodies);
        else if (entry.name.endsWith(".ts")) headers.push(path);
        else if (/\.(?:js|mjs|cjs|cs|csx|rs|mojo|🔥|c|h)$/i.test(entry.name)) bodies.push(path);
    }
}

function checkHeaders(target, ts) {
    const folder = join(root, "platform-" + target, "src");
    const headers = [], bodies = [];
    platformSources(folder, headers, bodies);
    const imports = new Set();
    for (const path of headers) {
        const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest);
        for (const item of source.statements) {
            if (!ts.isImportDeclaration(item) || !ts.isStringLiteral(item.moduleSpecifier)) continue;
            const clause = item.importClause;
            if (!clause || clause.isTypeOnly) continue;
            const group = clause.namedBindings;
            if (!clause.name && (!group || (ts.isNamedImports(group) && !group.elements.some(e => !e.isTypeOnly)))) continue;
            const from = item.moduleSpecifier.text;
            if (from.startsWith("./") || from.startsWith("../")) imports.add(resolve(dirname(path), from));
        }
    }
    for (const path of bodies) {
        assert.equal(dirname(path), join(folder, "native"), "Native file outside src/native " + path);
        assert(imports.has(path), "No platform header imports " + path);
    }
}

const ts = createRequire(join(compiler, "package.json"))("typescript");
for (const target of ["js", "rust", "mojo", "csharp"]) checkHeaders(target, ts);
checkNativeFiles(root, approved, remaining);
if (process.argv.includes("--publish")) {
    const folder = process.cwd();
    const prefix = relative(root, folder);
    assert(!prefix.startsWith(".."), "Run from the package being published");
    const { files } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    assert(Array.isArray(files) && files.length > 0, "Explicit package contents required");
    const published = files.map(file => {
        assert(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_.-]+)*$/.test(file)
            && !file.split("/").some(part => part === "." || part === ".."), "Expected an exact package path");
        return join(prefix, file);
    });
    for (const [path] of remaining) {
        assert(!published.some(file => path === file || path.startsWith(file + "/")),
            "Unapproved native file in package " + path);
    }
}
