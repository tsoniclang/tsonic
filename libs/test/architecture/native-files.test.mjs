import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkTargetFiles } from "./target-files.mjs";

const root = resolve(import.meta.dirname, "../..");
const compiler = process.env.TSONIC_ROOT ?? join(root, "../compilers/shared");
const moduleFile = join(compiler, "test/architecture/native-files.mjs");
const { checkNativeFiles } = await import(pathToFileURL(moduleFile).href);

const approved = [
    [
        "platform/csharp/src/native/Allocation.cs",
        28,
        "64f8b89952d51209166103259669c8617bdb54e9c30dc7ec9fe07b17f010549f",
        "Claude and Ada, 29 December 2026, A-2799, writable references for the counters.",
    ],
    [
        "platform/csharp/src/native/Diagnostics.cs",
        113,
        "7813a55a9e3855f6ba7644376e7cbcfe0da928edf4c3c3bbfd042e821dd88f0d",
        "Claude and Ada, 29 December 2026, host failure interface",
    ],
    [
        "platform/csharp/src/native/Hash.cs",
        21,
        "73bb8fb514db1142a8268e382dd51089e9fbd604379ae4ed71467bd542b21fc3",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/csharp/src/native/Interop.cs",
        15,
        "9708e24d2c337d8ba3e708e379960e864f93a73936344d7b5803b8b35e3ec7dd",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/csharp/src/native/Io.cs",
        126,
        "d6a722c307bee91deca4e1522df735932cf6cc3c7ca49560e782539793329ba7",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/csharp/src/native/Loop.cs",
        233,
        "51f2d52098eebaeced7eb33d255631a5c332c6393256f74586e0faccf04fb32d",
        "Claude and Ada, 29 December 2026, 523, executor last.",
    ],
    [
        "platform/csharp/src/native/Pointers.cs",
        45,
        "83e575701e110fa3df912e68f751ad581ec36e9cb8cb99ecfaffa440bc891e4e",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/csharp/src/native/SocketCalls.cs",
        18,
        "49b012596b377874f53081d82f0f3b97a8f1abb88a74c417849fe4d6ee8238af",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/csharp/src/native/Text.cs",
        25,
        "c3cb83a5bcdf9ba51ce079c68887501d9d97d327120e64980680ac95dceb03a0",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/csharp/src/native/Threads.cs",
        211,
        "1b3d295f5f2e8e02622e424747b90e712f69cfc10f3a4b84899524335eab878b",
        "Claude and Ada, 29 December 2026, A-2735 and B-2259, 9f1f61a0. Platform C# LLD §16, scope failures after joins.",
    ],
    [
        "platform/csharp/src/native/WordAccess.cs",
        26,
        "c5b85be581839ea10ff6eae42f996ab486bda175aa9165f6aa917b5ba85c765f",
        "Claude and Ada, 29 December 2026, 335, 34bb17e and coordination/signatures/csharp-native.txt.",
    ],
    [
        "platform/js/src/native/allocation.js",
        36,
        "562cb345c3d8083a313b43c4bedc5b90e401d56ca19a778835b53941f37c4d63",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/buckets.js",
        9,
        "6aa96a371d3b5560c6ae197944340209b9038264886fe925856c369d95ea148b",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/diagnostics.js",
        66,
        "7c13baeb1987a6385a0d113606d07ec2d4414de61069adc2688319845a4e1558",
        "Claude and Ada, 29 December 2026, 335, e7d4099. Common LLD-text-and-graphs §Native fault numbers.",
    ],
    [
        "platform/js/src/native/interop.js",
        7,
        "e655f91dddf3930a41ad9f637de62007604a4976478a42f30afe064350f2591b",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/loop.js",
        159,
        "bcb1fc41f552fd0a8baefe74bcbd920e1111ec79ec3b9b89ce48596313ed8b9f",
        "Claude and Ada, 29 December 2026, host turns",
    ],
    [
        "platform/js/src/native/pattern.js",
        48,
        "32fc19f52fe1f828a621d55d9f05da3f0b2203027db8bd802ead304b812363d0",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/text.js",
        10,
        "536b04f1cc95bd88b1bed6ddca2f021e5055eef3dc51196add78d74d1f3bef7f",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/threads.js",
        25,
        "4b71d3b7f48f8381d38884e3a275d2153df7022c056615b6a5e967483c6a8182",
        "Claude and Ada, 29 December 2026, 339, A-2624 and A-2627, c99d6c6 and coordination/signatures/js-native-loop.txt.",
    ],
    [
        "platform/js/src/native/words.js",
        7,
        "2972d339bd4bcc13eb2c68880639cd04020c94d53bddac85627e6164964faa38",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/mojo/src/native/__init__.mojo",
        0,
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/allocation.mojo",
        48,
        "dac0e42b90fd6f3de9aaf7e1d14fb37802df0c0c9a66c9be0363e5bfb62618ff",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/diagnostics.mojo",
        90,
        "b13f9075153bf8c6b7c939cb5c3473d6c4c1065af44fe19348e6463292dd4f0c",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/hash.mojo",
        34,
        "25e03c300f0f80c707d1e57db067fcd2a2b111cad13d05aabfa75063d5b1f28d",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/interop.mojo",
        17,
        "b8d367a4f832d12a9b4e8d24a3a1cd38300453e13ce98e2db07355abc85bf345",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/loop.mojo",
        264,
        "54032d282b7a99c2dcfde0d9f3b617be6b73c7a62a9ecfd7bc05a42089a5f068",
        "Claude and Ada, 29 December 2026, A-2848. Reserve a slot on the trailing caller executor.",
    ],
    [
        "platform/mojo/src/native/pointers.mojo",
        30,
        "e6171a2d4d7c21d71b29080c6157baf5c702602a47aba6b0887f0f6e68c456e0",
        "Claude and Ada, 29 December 2026, A-2801. Native span origins and read-only view of the loan.",
    ],
    [
        "platform/mojo/src/native/text.mojo",
        38,
        "d4fe939d98c19d5b9efd899de0544d7165e0f60a0ff2317b60912b5be801c499",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/threads.mojo",
        293,
        "57d576e2b78451e46d3c1c3e7eb75377fd2cd6e3a21f1fdf7a5bc1219fb66369",
        "Claude and Ada, 29 December 2026, A-2848 and A-2850. Stable join rights and a synchronous scope callback.",
    ],
    [
        "platform/mojo/src/native/word_ops.mojo",
        74,
        "c8fd0e99e006cc2f5dd8a2e6dd941d7f7295ad5249dc50f9b527d3c05dfaaf4c",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/rust/src/native/allocation.rs",
        75,
        "0df96903c296021ebb1fdf08d257fb28719a5d7d58188330a886597ad57b62ed",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/diagnostics.rs",
        60,
        "97b566ec527bcb066335fa5c247065223c80130ea6d1912ed9596092e701252c",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/hash.rs",
        18,
        "1a2530f0b380b35c6d17957fa5c76e24de29d45e98b17a4383ae78a1ba012515",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/interop.rs",
        2,
        "f3380c9357a4b6aade6cbbd1f9c4501548fec23cdbd159127be80ddd345deec9",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/io.rs",
        57,
        "40c9d4f2e081c84d273dd9df7afa970e855169b54fce32920660725cbeb500d3",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/lib.rs",
        15,
        "703a38d582af4599504fa7dc7ce0d802fd910e81032429a610a75714eb5156f0",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/loop.rs",
        185,
        "bb4a7119583a6d5472795cbc8ebcf43dcb301fd45bb00125b936e86401e9ef5c",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/native.rs",
        61,
        "6aafb971d51594462df9808158eae47df34665f64fd5a4376c75e63b23b550d5",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/pointers.rs",
        48,
        "e7dfb35c73ab0d956b9dd2fec151729074bd074676318f7c73fb34eb69df505e",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/text.rs",
        18,
        "cbd0ab3bf996575882403a4e714c5c53f08c50400913d0e058a2f6124150725e",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/threads.rs",
        162,
        "9ff3d0ba532ab39518cf9aa0eaa0ea5680c0c4ffa570ea084be5c77f55967482",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "platform/rust/src/native/word_ops.rs",
        31,
        "c0e3521b8d500cf048578b688dae8868c4a3650f08db9d8c7b4d3ac9b5d23ed6",
        "Claude and Ada, 29 December 2026, 335, 4e18171 and coordination/signatures/rust-native.txt.",
    ],
    [
        "packages/gpu/test/cost/checked.mojo",
        384,
        "39fa62bfca2da85a67925e2dd5b5ac3acda8788ac7b5831c33076fc974b73f94",
        "Claude and Ada, 29 December 2026, A-2860. Mojo GPU operations and owner-side checkpoint handoff.",
    ],
    [
        "packages/gpu/test/native/checkpoint.mojo",
        121,
        "9567a5c0c7d11d316bd62e9b4d92676fa5457e45cb62f4160b57eb710873f144",
        "Claude and Ada, 29 December 2026, A-2860. Mojo GPU operations and owner-side checkpoint handoff.",
    ],
    [
        "packages/gpu/test/native/kernel.mojo",
        184,
        "53f4a45dc29418dc4f9fdfacc849d349f5edcd071d406361fe178cb920647535",
        "Claude and Ada, 29 December 2026, A-2860 and Milo part-211, reply 476. GPU operations on the queue storage and device layout.",
    ],
    [
        "packages/gpu/test/native/waves.mojo",
        93,
        "d8065192af027f809fc0e74a70f4d0119016fb01a04092e2d23f604fea077aaa",
        "Claude and Ada, 29 December 2026, A-2860 and Milo part-211, reply 476. GPU operations on the queue storage and device layout.",
    ],
    [
        "platform/mojo/src/native/gpu_memory.mojo",
        947,
        "abbfbacc00ce3264b1d040f56e393fc753895c32631f497c5831a074f91c016e",
        "Claude and Ada, 29 December 2026, A-2860 and Milo part-211, reply 476. GPU operations on the queue storage and device layout.",
    ],
    [
        "platform/mojo/src/native/gpu_schedule.mojo",
        230,
        "ffbd150b95a0f682c72ce5cfb986cc258bd63783ad6e5bd0c87905d6c7d185cd",
        "Claude and Ada, 29 December 2026, A-2860. Mojo GPU operations and owner-side checkpoint handoff.",
    ],
    [
        "platform/mojo/src/native/gpu_transfer.mojo",
        139,
        "8ff1d6de0a51106798eadbce904ff66aa73841f3a32de6ede68387ddea70bd0c",
        "Claude and Ada, 29 December 2026, A-2860. Mojo GPU operations and owner-side checkpoint handoff.",
    ],
];
// Frozen unapproved source. Retire a row with its file. Never add rows here.
const remaining = [
    ["packages/gpu/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["packages/gpu/src/math.mojo", 129, "b4a07037f6663f5b5b317f5099ea1fa99954ff88bcf10d7a2fe0462d53599fef"],
    ["packages/json/test/cost/json.cs", 51, "7a811fd9e6a4c2f90a2671332a5868d0cb4e7f32f17291f1185aa8147643ebab"],
    ["packages/json/test/cost/json.mojo", 126, "90afa04040fa7afaf52a9371e4fa74dfe2eb143be4317a4e3bf840ba69216ac4"],
    ["packages/json/test/cost/json.rs", 56, "ed0f4fab5fcfbe0f3d4ad49969b6c4e26814e8c0f16b951b3857ff2c042c8011"],
    ["packages/memory/test/cost/memory.cs", 33, "879a0a4c2bf1f32e16fe65599ae9a29013bcde083f02ff2f271d74deaab86c5f"],
    ["packages/memory/test/cost/memory.mojo", 40, "1bcf5093e2522a50b09db9f11c4184075514a2c1e80db070d67d420047884b11"],
    ["packages/memory/test/cost/memory.rs", 42, "2bc52f3c1e6abeb1a038b0993292db765c215fbbdb033eb553885caa3b733956"],
    ["packages/memory/test/native/Probe.cs", 83, "ae53a6d01c2f16b37d31a3bf3111b1d1d5b5fbb750d70a15580f108bcb1e1a17"],
    ["packages/memory/test/native/probe.rs", 18, "673350b3c2c111a3043a836d2d621dc556223a3b48f2a5366c10ffe524273485"],
    ["packages/pointers/test/cost/pointers.cs", 59, "e944d53eeb1ea025d168ba528435d21fbef06383607862385aa0a891ebe1e4f0"],
    [
        "packages/pointers/test/cost/pointers.mojo",
        77,
        "cc696f538c06420b0da786d35e58fb073f106e1850efc3eba28de9ea236205c8",
    ],
    ["packages/pointers/test/cost/pointers.rs", 47, "9cdd7d836b21260008cf863f602d683756200afcc50ae83347c8391e3cb3bf8c"],
    ["packages/pointers/test/native/Probe.cs", 138, "f915be23d1f403069fb90426d115b6fa1773ab97e54961779fc9d7f01489368d"],
    ["packages/pointers/test/native/probe.rs", 42, "5b930ca09f8c6d850276bb59d619430675f86f18fa0176557cc2f9c87425e565"],
    ["packages/simd/test/control.mojo", 71, "4b177dc46caab8bf1c059f2b647f207c4a2f84b6b8cbed96d6c46b84be5794dc"],
    ["packages/simd/test/control.rs", 73, "7001c44332c2b748493c35d8a4faad68919714c4d624c40307847f3e50a6aa30"],
    ["packages/simd/test/native/Probe.cs", 173, "cfcad45eb681da6a3896e527bb26e170cba5a131f169e6941f9eb77d2dd3a3e9"],
    ["packages/simd/test/native/Speed.cs", 152, "0c572981b5af1538b0fa9817fba2d6c86e5de621ab4d79728ab260ed6e3b2d8c"],
    ["packages/simd/test/native/probe.rs", 46, "3206b98782039583ed0296aa08f6de77c72f6d7616208efdea6ff15640b6a54b"],
];

// LLD 16. Each row names a path, core team decision, measurements and shared tests.
checkTargetFiles(root, [
    {
        path: "common/src/collections/buckets.js.ts",
        decision: "Claude and Ada, 29 December 2026, A-2851. Map keys to stable row numbers in the engine.",
        measurements:
            "The engine holds only keys and indices. Common owns values and insertion order. Common LLD, Collections.",
        tests: "test/contracts/classes/map/use.ts and test/contracts/classes/set/use.ts",
    },
    ...["csharp", "mojo", "rust"].map(target => ({
        path: `common/src/collections/seed.${target}.ts`,
        decision: "Claude and Ada, 29 December 2026, A-2851. Select the process seed and common block reader.",
        measurements:
            "One seed per process, fixed seed in evaluation. Mix four UTF-8 bytes or two UTF-16 units per step.",
        tests: "test/contracts/classes/map/use.ts and test/contracts/classes/set/use.ts",
    })),
    {
        path: "common/src/patterns/search.js.ts",
        decision: "Claude and Ada, 29 December 2026, A-2851. Use the Unicode engine after common grammar validation.",
        measurements:
            "Two offsets per capture including the full match. Validate each participating boundary in the adapter.",
        tests: "test/contracts/common/patterns.ts and test/contracts/library-classes/pattern/use.ts",
    },
    ...["csharp", "js", "mojo", "rust"].map(target => ({
        path: `common/src/text/units.${target}.ts`,
        decision:
            "Claude and Ada, 29 December 2026, A-2851. Select the native text units and retain common conversion.",
        measurements:
            "Read at a native offset without rescanning the prefix. C# and JS use UTF-16 units, Mojo and Rust use bytes.",
        tests: "test/contracts/common/scalars.ts and test/contracts/library-classes/text/use.ts",
    })),
    {
        path: "common/src/threads/notice.js.ts",
        decision: "Claude and Ada, 29 December 2026, A-2858. Post channel notices to the owning JavaScript loop.",
        measurements:
            "Only a port and numeric ticket travel. Use the existing loop subscriptions without a readiness broker.",
        tests: "test/contracts/threads/channel-async.ts and test/contracts/threads/reached-pooled.ts",
    },
    ...["js", "mojo"].map(target => ({
        path: `packages/gpu/src/scalar.${target}.ts`,
        decision: "Claude and Ada, 29 December 2026, A-2851. Bind the scalar operations of gpu:math.",
        measurements:
            "JavaScript rounds single results at its number boundary. Mojo calls device math directly. See packages/gpu/docs/kernel.md.",
        tests: "packages/gpu/test/kernel/numbers.ts",
    })),
    {
        path: "common/src/executor/drive.js.ts",
        decision: "Claude and Ada, 29 December 2026, host turns",
        measurements: "Node runs the host event loop. A blocking wait would prevent delivery.",
        tests: "platform/js/test/turns.test.mjs",
    },
    ...[
        ["child_process/system", "Own the child wait, monitor and reaper.", "child_process/spawn.ts"],
        ["fs/source", "Keep the watch tree and registrations under one mutex.", "fs/recursive-watch.ts"],
        ["os/host", "Cache the Mach port and group interface addresses by name.", "os/host-snapshots.ts"],
        ["process/host", "Serialize mask changes and own the signal table.", "process/signal-release.ts"],
    ].map(([module, reason, example]) => ({
        path: `common/src/${module}.rust.ts`,
        decision: "Claude 341 and Ada A-2636, 2026-12-29. " + reason,
        measurements: "One implementation for Rust and the service used by C# and Mojo. No timing comparison.",
        tests: "modules/node/test/cases/" + example,
    })),
    {
        path: "common/src/hash/wide.js.ts",
        decision:
            "Core 2026-12-28 A-2505 and Claude 263. Pair 32-bit halves inside SHA-384 and SHA-512 compression only.",
        measurements:
            "LLD-crypto §6. On 64 million bytes the portable wide rounds took 24199.092 and 23789.480 ms against 2435.866 ms for SHA-256.",
        tests: "test/contracts/common/hash.ts with split updates, copy, repeated digest and nonzero windows for both widths",
    },
    {
        path: "common/src/hash/engine.csharp.ts",
        decision: "Core 2026-12-28 A-2498 and Claude 304. Private transferable IncrementalHash state behind Mutex.",
        measurements:
            "LLD-crypto §6. SHA-256 on 64,000,000 bytes took 952.059 ms through common Engine and 38.199 ms directly.",
        tests: "test/contracts/common/hash.ts including independent suffixes, repeated snapshots and an invalid name",
    },
    ...["digest", "mac", "derive"].map(operation => ({
        path: `common/src/hash/${operation}.csharp.ts`,
        decision: "Core 2026-12-28 A-2493 and Claude 287. Static CLR operations for complete inputs only.",
        measurements: "SHA256, 64,000,000 bytes. Common 952.059 ms and direct HashData 38.199 ms. LLD-crypto §6.",
        tests: "test/contracts/common/hash.ts and the C# five-algorithm comparison",
    })),
    ...["js"].flatMap(target =>
        ["digest", "mac", "derive"].map(module => ({
            path: `common/src/hash/${module}.${target}.ts`,
            decision: "Core 2026-12-28 A-2493. Use the host for whole inputs and keep reusable state common.",
            measurements:
                "LLD-crypto §9. Node 26.13.1 SHA-256, 64,000,000 bytes. Common 2052.725 ms, selected 59.763 ms with slice conversion.",
            tests: "test/contracts/common/hash.ts",
        })),
    ),
    ...["js", "csharp"].map(target => ({
        path: `common/src/hash/equal.${target}.ts`,
        decision: "Core 2026-12-28 A-2483 and Claude 282. Select the host byte comparison independently of Engine.",
        measurements: "One named re-export of equal and zero bodies. LLD-crypto §7.",
        tests: "test/contracts/common/hash.ts",
    })),
    ...["rust", "mojo"].map(target => ({
        path: `common/src/tasks.${target}.ts`,
        decision: "Core 2026-12-28 A-2449. Select the ordinary loop for microtask and uncaught.",
        measurements: "Two named re-exports, four functions, zero bodies and no additional queue.",
        tests: "Part 9 suspension traces, registration failure and microtask order.",
    })),
]);
// The inventory checks exact bytes and review decisions. Check placement
// and reachability independently, including files not yet on that list.
function platformSources(folder, headers, bodies) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
            platformSources(path, headers, bodies);
        } else if (entry.name.endsWith(".ts")) {
            headers.push(path);
        } else if (/\.(?:js|mjs|cjs|cs|csx|rs|mojo|🔥|c|h)$/i.test(entry.name)) {
            bodies.push(path);
        }
    }
}

function checkHeaders(target, ts) {
    const folder = join(root, "platform", target, "src");
    const headers = [],
        bodies = [];
    platformSources(folder, headers, bodies);
    const imports = new Set();
    for (const path of headers) {
        const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest);
        for (const item of source.statements) {
            if (!ts.isImportDeclaration(item) || !ts.isStringLiteral(item.moduleSpecifier)) {
                continue;
            }
            const clause = item.importClause;
            if (!clause || clause.isTypeOnly) {
                continue;
            }
            const group = clause.namedBindings;
            if (!clause.name && (!group || (ts.isNamedImports(group) && !group.elements.some(e => !e.isTypeOnly)))) {
                continue;
            }
            const from = item.moduleSpecifier.text;
            if (from.startsWith("./") || from.startsWith("../")) {
                imports.add(resolve(dirname(path), from));
            }
        }
    }
    for (const path of bodies) {
        assert.equal(dirname(path), join(folder, "native"), "Native file outside src/native " + path);
        if (target === "mojo" && path === join(folder, "native", "__init__.mojo")) {
            assert.equal(readFileSync(path).length, 0, "Expected an empty Mojo package marker");
            continue;
        }
        assert(imports.has(path), "No platform header imports " + path);
    }
}

const ts = createRequire(join(compiler, "package.json"))("typescript");
for (const target of ["js", "rust", "mojo", "csharp"]) {
    checkHeaders(target, ts);
}
checkNativeFiles(root, approved, remaining);
if (process.argv.includes("--publish")) {
    const folder = process.cwd();
    const prefix = relative(root, folder);
    assert(!prefix.startsWith(".."), "Run from the package being published");
    const { files } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    assert(Array.isArray(files) && files.length > 0, "Explicit package contents required");
    const published = files.map(file => {
        assert(
            /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_.-]+)*$/.test(file) &&
                !file.split("/").some(part => part === "." || part === ".."),
            "Expected an exact package path",
        );
        return join(prefix, file);
    });
    for (const [path] of remaining) {
        assert(
            !published.some(file => path === file || path.startsWith(file + "/")),
            "Unapproved native file in package " + path,
        );
    }
}
