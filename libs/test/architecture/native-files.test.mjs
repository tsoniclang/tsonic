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
        "a82ff556c669c361b9e09882e8d2b667105f3b23a20b92e7318c2dc896f6f7d5",
        "Claude and Ada, 31 December 2026, Owner is an interface.",
    ],
    [
        "platform/csharp/src/native/Hash.cs",
        8,
        "cfefd826feb22f028ebfa9bd0a55a8f3fd37a8faf896ca2e416c06f7df851386",
        "Lena and Noor, 31 December 2026, Lena 008. Hash the entire borrowed range with the CLR process key.",
    ],
    [
        "platform/csharp/src/native/Interop.cs",
        15,
        "dfaca9d62c5ae0dc5c804ff82e53b13933dd4ec6de22c6348eb5c6aa69748977",
        "Claude and Ada, 31 December 2026, Owner is an interface.",
    ],
    [
        "platform/csharp/src/native/Io.cs",
        132,
        "39b5ee3ab9247a4025d4a6fa371eb7e577a91a62b62f470a5a5ba10049c468f7",
        "Claude and Ada, 31 December 2026, Owner is an interface.",
    ],
    [
        "platform/csharp/src/native/Loop.cs",
        236,
        "2215bf031fd0a427d2156ff7ab0d3f800050ad5b26ce4442bc78606694e1c205",
        "Claude and Ada, 31 December 2026, Owner is an interface.",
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
        54,
        "1deb6dc40fd654048a51c9247510c02a781b9ed09878bb37a326fab7f64ee54e",
        "Claude and Ada, 1 January 2027, A-3889. Join a borrowed range of strings and decode checked UTF-8 in one call. Search the borrowed UTF-16 suffix using ordinal equality.",
    ],
    [
        "platform/csharp/src/native/Threads.cs",
        227,
        "9d53aebb1ee2d4c2ede57ac62a00ad44eaea84aa950126ee42d91c0fc659dd48",
        "Claude and Ada, 31 December 2026, B-2902. Release a lock only at the end of its grant.",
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
        69,
        "689e855528513cec9738e57fb01cbebd37027d80c8c350c5cc8985aba9967a28",
        "Juno and Ada, 31 December 2026, from-juno-037 and from-ada-033. Platform JS LLD and common LLD-text-and-graphs §Native fault numbers.",
    ],
    [
        "platform/js/src/native/interop.js",
        7,
        "e655f91dddf3930a41ad9f637de62007604a4976478a42f30afe064350f2591b",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/loop.js",
        170,
        "24c95674cf58c74e1286fb5a6b00c3713b6edc65dcfd4a256a3589d840a45706",
        "Claude and Ada, 31 December 2026, pass the executor to retirement and release.",
    ],
    [
        "platform/js/src/native/pattern.js",
        48,
        "32fc19f52fe1f828a621d55d9f05da3f0b2203027db8bd802ead304b812363d0",
        "Claude and Ada, 29 December 2026, 325 and A-2616. Platform JS LLD §Machine boundary.",
    ],
    [
        "platform/js/src/native/text.js",
        26,
        "56de50441cee7fdc044b0fd0540ab0e70ac22da557855264576ced2fb5409bdf",
        "Ada and Juno 118, 31 December 2026, Claude B-3060 and B-3061. Check UTF-16 slice endpoints and scalars before calling the host.",
    ],
    [
        "platform/js/src/native/threads.js",
        32,
        "d22ea906a9d2a5c665ce3ad70cea63c154ecf89e7afaba86a0b21029b584cc84",
        "Claude and Ada, 31 December 2026, B-2902. Release a lock only at the end of its grant.",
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
        51,
        "a3913c481d4cff36a386e2885d00e5d9ccce6eb9bd22e828865b408e1629d09b",
        "Claude and Ada, 29 December 2026, A-2870. Allocation identity.",
    ],
    [
        "platform/mojo/src/native/diagnostics.mojo",
        92,
        "2af3388e9a6342ad3b76b475c3d2f85d3efdfd9b301f70e7e069802898eb1d05",
        "Claude and Ada, 29 December 2026, A-2870. Preserved native causes and delivery.",
    ],
    [
        "platform/mojo/src/native/fs.mojo",
        21,
        "5ef57cdf2add3a7a715a57c5ef33ca01642e77a56ac63143619e0ec1800828ad",
        "Claude and Ada, 29 December 2026, Milo part-265, replies 543 and 544, A-2935. Synchronous file operations on a worker.",
    ],
    [
        "platform/mojo/src/native/hash.mojo",
        41,
        "ec7d45bd482a5c6c8edd1fc32e51c22435581472fb361b117cb09b70a230b068",
        "Claude and Ada, 29 December 2026, Milo part-285, replies 571 and 573, A-2961. Bounded standard file read for the process seed.",
    ],
    [
        "platform/mojo/src/native/interop.mojo",
        17,
        "b8d367a4f832d12a9b4e8d24a3a1cd38300453e13ce98e2db07355abc85bf345",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/mojo/src/native/loop.mojo",
        291,
        "ee080713a03750991d6a9239c3edad6aaeea200dd0d2d1c5744bedb63f4825de",
        "Ada and Kira, 2fd90da287, executor reservations. Ada and Claude, 2 January 2027, B-3516, dad27904f2. Publish the process registry once across Mojo global teardown.",
    ],
    [
        "platform/mojo/src/native/pointers.mojo",
        30,
        "e6171a2d4d7c21d71b29080c6157baf5c702602a47aba6b0887f0f6e68c456e0",
        "Claude and Ada, 29 December 2026, A-2801. Native span origins and read-only view of the loan.",
    ],
    [
        "platform/mojo/src/native/text.mojo",
        36,
        "e11d217d68281807e89eacdcd1bf1ef92d2eb07af49212a789171ae109a21357",
        "Ada and Kira 030, 31 December 2026, Claude B-3060 and B-3061. Match the checked UTF-8 slice and scalar messages during evaluation.",
    ],
    [
        "platform/mojo/src/native/threads.mojo",
        312,
        "2dffeef43d17be2624e4df139c869f9f7abf1bd38ef9f641db6a30789f2687b6",
        "Claude and Ada, 2 January 2027, B-3517, 70e50b19b0. Access atomic fields directly through _lendstate and release a lock only at the end of its grant (B-2902).",
    ],
    [
        "platform/mojo/src/native/word_ops.mojo",
        74,
        "c8fd0e99e006cc2f5dd8a2e6dd941d7f7295ad5249dc50f9b527d3c05dfaaf4c",
        "Claude and Ada, 29 December 2026, 341, A-2635, edb988e9 and coordination/signatures/mojo-native.txt.",
    ],
    [
        "platform/rust/src/native/allocation.rs",
        76,
        "3d4f284e8f50927c5a5b208f3e9f519f1ddcc54a99a603e3b0b062973e9bbed0",
        "Claude and Ada, 31 December 2026, platform grants, typed reservations and native boundaries.",
    ],
    [
        "platform/rust/src/native/clock.rs",
        47,
        "dfe550e1efd49ae3b415982f6efa6b99f8bad8846172495cb11d864fbb35bebb",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "platform/rust/src/native/descriptor.rs",
        147,
        "df61b6e5ec1011ae6fad2869409dd28ebcf6d792d7a14ebcb9324532b6f0714d",
        "Claude and Ada, 31 December 2026, platform grants, typed reservations and native boundaries.",
    ],
    [
        "platform/rust/src/native/diagnostics.rs",
        69,
        "702c1ec3952dd39a5db55e29056725d6df63bcf3e54079ec44eb6299a5ee4f2d",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Borrow the fault name from its receiver.",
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
        145,
        "5338992dddbd896c1a960f418e8e7c5b80ec45bffafd529cf19776688adb66ae",
        "Claude and Ada, 31 December 2026, platform grants, typed reservations and native boundaries.",
    ],
    [
        "platform/rust/src/native/lib.rs",
        17,
        "a1298d9900d3ac1960a4a340cc248624e7734b41e1c371516043503625c3c125",
        "Claude and Ada, 31 December 2026, platform grants, typed reservations and native boundaries.",
    ],
    [
        "platform/rust/src/native/loop.rs",
        256,
        "f7ddbaf83a3da21ebee37a5ca7ae2c6203f8915c623a639d6603be890230d937",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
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
        "9fc0ba8afce9a491dc8a0d6fc93d6897a96ef1d3de964a6923efee725552b1f4",
        "Claude and Ada, 31 December 2026, plain prefix copy under the raw contract.",
    ],
    [
        "platform/rust/src/native/text.rs",
        37,
        "c030e6eb9881069669ff2bfdf027ee359193e30d545f5b43caf806ee112b7fca",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Check the original UTF-8 boundaries and own the retained range.",
    ],
    [
        "platform/rust/src/native/threads.rs",
        205,
        "0312dc9170abc60152d751c3553099400d9e00bc3dfe16b4b14e0fc8b4a9bb31",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "platform/rust/src/native/word_ops.rs",
        32,
        "3e71700179befca334a56137210fa0be78d28d5486b9aac29c72cae592fc028f",
        "Juno and Ada, 31 December 2026. Recover the mapped address in the checked non-null pointer carrier.",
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
    // Contract test inputs present byte for byte before the library move in 47b34fb395.
    [
        "test/contracts/classes/speed/allocation.cs",
        20,
        "8bcf46c959f3e39668564515590a94b1d9a60b332f9c840c026dbfa0927ce125",
    ],
    [
        "test/contracts/classes/speed/allocation.mojo",
        14,
        "79864eb018072bda99044ff499cab164f5621c8651c0af5aaa878b68f89e5446",
    ],
    [
        "test/contracts/classes/speed/allocation.rs",
        9,
        "fbbe5096c7ca77eccc2976d98fa4895227823dc36b371db0e0fbea4b980e1c3a",
    ],
    [
        "test/contracts/classes/speed/allocations.cs",
        16,
        "5b26bd67bb09140feb9969cf443944efe1aba91b2f69a04f1d04d5afa801c685",
    ],
    [
        "test/contracts/classes/speed/allocations.mojo",
        31,
        "12c50fbd2c126da6e27ca4cf8faf46286db297a59d1388b2f5531c607f66db43",
    ],
    [
        "test/contracts/classes/speed/allocations.rs",
        8,
        "e01dbe5f96088f364b1578ed5ca4d2f4116aff3bd71beab855abb3404ad2f3a1",
    ],
    ["test/contracts/classes/speed/arc.cs", 23, "45a07518c143b5f6356942a838699595b6af4714b31332ad6f7e803f1f7da2f2"],
    ["test/contracts/classes/speed/arc.mojo", 24, "be124916d7e62f6177d90162331263c3d1afb937194c43bf12d07004724fdc2b"],
    ["test/contracts/classes/speed/arc.rs", 13, "6256207f921d0860824ecbb86f3b0888efcaee0416a357c3a2c956162b51f3a3"],
    ["test/contracts/classes/speed/atomic.cs", 19, "c092da820028b7738a39f35c2f5b4c5478f54b66659f9169c67a7094d9b8b204"],
    [
        "test/contracts/classes/speed/atomic.mojo",
        10,
        "9016d56737476c8eb2fe6230f5d28f0818e7e11bce266a61029d39c4fdd5e440",
    ],
    ["test/contracts/classes/speed/atomic.rs", 10, "5b084a2bb394c2c25ca8832cdfa2c6e6a9f37658d2ba00a2ab7ddc4be8b7d76c"],
    ["test/contracts/classes/speed/cell.cs", 20, "092c231c89fa6907256d0410e4430a38bc1ab270af0cfcf0667bd0e34c2fdf2e"],
    ["test/contracts/classes/speed/cell.mojo", 9, "d27a286f5b7804db3739d5f54ebd1cb3462113c2770719be6ca4512db9db655c"],
    ["test/contracts/classes/speed/cell.rs", 9, "33c06afba1f1ed2543e1c61086742374e68362bf3794c216bd4e4fc7cb20c5ff"],
    ["test/contracts/classes/speed/channel.cs", 20, "eaf422ef067589c1d9b3448fcccf8decc6ea70338cad4193ad85fb28d5adc70a"],
    [
        "test/contracts/classes/speed/channel.mojo",
        12,
        "7064d1fa6878b0adb07992b304264d302a8b425a3603715f9fa70ff88cfc3039",
    ],
    ["test/contracts/classes/speed/channel.rs", 9, "2659ecd1496104058c8b95394f463e03d2fafc9fdf98743a8297ec9c35290f47"],
    ["test/contracts/classes/speed/checked.cs", 19, "1522da9977d8d509e3b5fdbcf6a42d64374650d043cb39af987c579e1cb4e5a2"],
    [
        "test/contracts/classes/speed/checked.mojo",
        10,
        "789f52bedb2ac55aa01dcde4bf82e94c312232159b152ea236ca0884e76b85ec",
    ],
    ["test/contracts/classes/speed/checked.rs", 8, "244b9b9dc9ee766b33369775a3a03f5a53cbac5c65c2f83a1c68a114abe55100"],
    [
        "test/contracts/classes/speed/condition.cs",
        20,
        "4991e4d772ff4d12a18f2eaabe9f136f41a960c348c9b20fb7bb2074568b1038",
    ],
    [
        "test/contracts/classes/speed/condition.mojo",
        16,
        "d5d3ddbc05b5760155cba7c925d5e39142e7c330f335f6efe3f7bd6bc3a5d2d7",
    ],
    [
        "test/contracts/classes/speed/condition.rs",
        9,
        "4869e1298ca072357d115747b23000450481f392fc21eaf25d5c862fd19f1310",
    ],
    ["test/contracts/classes/speed/index.cs", 20, "eb6b900536cdf72429076adf5c2929a70e9271817d8b3c3bb8ed68f15bcba68d"],
    ["test/contracts/classes/speed/index.mojo", 9, "808ad0b4f8641b205e4a0464f01dde4889577eff667187398de62a8d39bae1ee"],
    ["test/contracts/classes/speed/index.rs", 9, "43557b759e1e230aff365434fa18d594bc1d92aca6325c6d7222faaa537fe00c"],
    ["test/contracts/classes/speed/io.cs", 20, "d679c0bf641e90bbb18f4ef2624549c7ff99dc3fd6ef59e446dabf14e050d57d"],
    ["test/contracts/classes/speed/io.mojo", 12, "1b018dd7a328692e56409ce18a19756fdb804487c7f17247beb24690f31efb0b"],
    ["test/contracts/classes/speed/io.rs", 11, "cdafcb37d4173b53559f068fba7573230ebc671112c8384ff7473d1af6f09902"],
    ["test/contracts/classes/speed/map.cs", 20, "b57729e1b298061f2887d236001a10482198fefdc67b8056e7da83a27ae65e90"],
    ["test/contracts/classes/speed/map.mojo", 9, "4b4ff63884ab14ac4c09da6eb42e0c2969f55b9b7e4dc65a261e2bef5a11d1fa"],
    ["test/contracts/classes/speed/map.rs", 9, "835942c897724597bc2e2fdfe96423e2abaadd1d0b64af5cb594d3cfae300400"],
    ["test/contracts/classes/speed/mutex.cs", 20, "0b63028c1b1288eee06deee2699bdaa544e228f09b64a04777a91926185e6759"],
    ["test/contracts/classes/speed/mutex.mojo", 19, "6494f21cc0089f944b47bf3fc56e34185be4732a65941ce9d4458137b3d2338d"],
    ["test/contracts/classes/speed/mutex.rs", 10, "d527e30016bea4137ba715a0cdca4c9d2db180e07ebc2b76b1977a223d62f439"],
    [
        "test/contracts/classes/speed/ownership.cs",
        21,
        "523c0e0d1faf68c6d7a1060ef8a9e63fe7c5809e6f0bb54409c6bc2c457efe3e",
    ],
    [
        "test/contracts/classes/speed/ownership.mojo",
        10,
        "cb38335bd50df13773f3b5042d50a1a31fc7a1c677e29414f647ead131af673a",
    ],
    [
        "test/contracts/classes/speed/ownership.rs",
        8,
        "4743451d7e0561a2762546c64c846bb93114aab9672fcc591fbe36eb5a6684f2",
    ],
    [
        "test/contracts/classes/speed/pointers.cs",
        21,
        "30865e8c1e68e03c26dbc48f9bb7187ece7c3a4f47c6f8b6e5b63f1f463ecc60",
    ],
    [
        "test/contracts/classes/speed/pointers.mojo",
        13,
        "72d1493ed2e9f39e28f6f4c6b11f65f425d2ee27ddec5e3d616c66e362137d81",
    ],
    [
        "test/contracts/classes/speed/pointers.rs",
        10,
        "f70d844c7b27945c28796422df5bdfe29645aa4ac62d125739479715eca03a2e",
    ],
    ["test/contracts/classes/speed/rc.cs", 23, "aa988942e6bce0d612b9f22b5ab2b8ae78f8f9ee48cb2aa91340757a88235080"],
    ["test/contracts/classes/speed/rc.mojo", 18, "1be64458a2a7ee8208afab23af0a2872a18c4394c33f624e872a878f4fe203f3"],
    ["test/contracts/classes/speed/rc.rs", 13, "2789897e815a9aa781259febf039c3c27a6651279a7f1d5b59b885fe7fc23db9"],
    ["test/contracts/classes/speed/set.cs", 20, "f08160e8dacbe1e919aa08a40b7419713215a66010ca11c635666b97f862db3d"],
    ["test/contracts/classes/speed/set.mojo", 10, "8a583d6a69ee0185d3b6b2a3196cfa9b5692767ff27e2b830e23ce72082da1ab"],
    ["test/contracts/classes/speed/set.rs", 9, "ecf4b6a9ecd7b930eb4b280c255130288ddc854b51d9a6e2a3a43c2c130cc40b"],
    ["test/contracts/classes/speed/slot.cs", 19, "719bd8195ff9c393d961446ca35d50a146e5a651805735b4bcab79af8c61669e"],
    ["test/contracts/classes/speed/slot.mojo", 17, "690d00ddff23879aeac56dff35149616be788a00fe8142b5084bef155e99caf9"],
    ["test/contracts/classes/speed/slot.rs", 9, "70db87ee78e30cf99e2f72dfd52914c492295a1e96b928e519dfc808438f05d1"],
    ["test/contracts/classes/speed/tasks.cs", 20, "f2f7cb64f12a7858ed0aa7d8da88bdd08b4bf130cfa088bec396314b6ef43bb7"],
    ["test/contracts/classes/speed/tasks.mojo", 9, "f1d5bf369dd833c7a4a52af9b9fb11c798da928e7e7d76d6d1366cd7ad5c5d89"],
    ["test/contracts/classes/speed/tasks.rs", 28, "a665c42df19bd391397f394f59868064670a0a30406d6834466c7945aea64971"],
    ["test/contracts/classes/speed/threads.cs", 24, "0fe9ee3904e210c7c821b7ebe3771a7f33555c3a92a44b199b54b4cb6fab30c8"],
    [
        "test/contracts/classes/speed/threads.mojo",
        21,
        "5948553b12ee5f0b9a8737f1519acc96af53901e04cc68bfd8ecd6a9b2aaf0fb",
    ],
    ["test/contracts/classes/speed/threads.rs", 9, "3a4ac3567e312eafc285c9c71817f65a999623d851c5af402a5b614c67e70360"],
    ["test/contracts/classes/speed/timer.cs", 20, "89a7bf8a5f932ebdef93510e2805c962b32817d93f4edc38a6646a44fda6a455"],
    ["test/contracts/classes/speed/timer.mojo", 12, "8a284d46bf7ebeb6a544c5130c14904221724801e6f77c21c13a94b81c6667ab"],
    ["test/contracts/classes/speed/timer.rs", 9, "5ff091116fc8ac620dc231e84471aa97694fae1928815e1753deaf8f3b1c0090"],
    [
        "test/contracts/library-classes/ast/speed.cs",
        16,
        "96a5073b7df27f8e54acb0496b994f6f3f6a4b65f93894e9ab0372d3d9c2038a",
    ],
    [
        "test/contracts/library-classes/ast/speed.mojo",
        17,
        "3ff878bc6277e17ade2c9aa346da5714216baaf0243dbc5a5f8f7dea4971e880",
    ],
    [
        "test/contracts/library-classes/ast/speed.rs",
        18,
        "f98d556fa12c10ec55fcba1b4a6b2ee2149ed4f75b2bb9aa15d5d713eeabec9e",
    ],
    [
        "test/contracts/library-classes/failure/speed.cs",
        16,
        "b7045cf617de908cc6f11dcd0a5d4596fa1d6c5deafeaa5869bb953c6f2bd3a2",
    ],
    [
        "test/contracts/library-classes/failure/speed.mojo",
        22,
        "9bf50d4fbfef57f1233651d81c88ab741e9d241c5577e3b27a112b3db5ab1f11",
    ],
    [
        "test/contracts/library-classes/failure/speed.rs",
        22,
        "42a5dd94f0f82f47ebb5852b373c4a39512b487ad207d385a08830adbffa151c",
    ],
    [
        "test/contracts/library-classes/host-failure/speed.cs",
        16,
        "9c5cc7792ec286f3869464a9162ad192e088bad9b67b70fd58e21ed09f01746c",
    ],
    [
        "test/contracts/library-classes/host-failure/speed.mojo",
        23,
        "6f94eb1d25f6e49c3fa9d627fef8f35a8456445ae7c224b39d2ec5b8906f1111",
    ],
    [
        "test/contracts/library-classes/host-failure/speed.rs",
        18,
        "6ce9db5ba892dede84532a75b10e4f8393be5266e2830bc64a2e87d68989b326",
    ],
    [
        "test/contracts/library-classes/interop/speed.cs",
        20,
        "207e97e5d93b6af05127d386c301f49668f341522f37881fe50059f9add5c15f",
    ],
    [
        "test/contracts/library-classes/interop/speed.mojo",
        25,
        "102ee7f83602112e4051819955be123604733f2356e3b2a95f0b643bd883fa0a",
    ],
    [
        "test/contracts/library-classes/interop/speed.rs",
        23,
        "08620a8a1b9eb8ee14defeca7b11368c775ccfb1bbc9697adeb4afee4fefa0a5",
    ],
    [
        "test/contracts/library-classes/pattern/speed.cs",
        17,
        "554791dc19693dc13e9ef4d1f474dac5a7ec0748e22363fc6ff402424a74daea",
    ],
    [
        "test/contracts/library-classes/pattern/speed.mojo",
        17,
        "c238d41e82dcb2e35a9ca7b81b38b59b9983fbf453e9f604dc858862db645270",
    ],
    [
        "test/contracts/library-classes/pattern/speed.rs",
        18,
        "2603a58e7d9bab5248d5cdbd71bf21e9cdef6e1e3db338d4e1570e9bf175d09e",
    ],
    [
        "test/contracts/library-classes/prelude/speed.cs",
        16,
        "74857c5f86acda44f119c6cb07230ab383ed58fde5ef21a992abcceca3152edf",
    ],
    [
        "test/contracts/library-classes/prelude/speed.mojo",
        17,
        "3772ca8d44217ffa68fcb442b08c8543385ab0832d64ef65f8ab832d0eaf1c90",
    ],
    [
        "test/contracts/library-classes/prelude/speed.rs",
        18,
        "5b9976a7fd7378d0c608e4db7be089f966be6ed5514dd48bbf2658ffc1b89a40",
    ],
    [
        "test/contracts/library-classes/text/speed.cs",
        16,
        "ae910145c996db864723cc96301cd1908c1d9c3a14b58ddb2dbf9d0a6b4248a3",
    ],
    [
        "test/contracts/library-classes/text/speed.mojo",
        17,
        "beec9bb072c7b31394306e631d52cda0f3d0ee8795a73c48797b68a6a44d80ab",
    ],
    [
        "test/contracts/library-classes/text/speed.rs",
        18,
        "02b7036c0f1c39062b798a6946efc725187e30f4d45f364b04be0e21831cd9af",
    ],
    ["test/contracts/values/address/Address.cs", 4, "8da5ed21c512ce8189836739628537d68ad5f0143a49ac2a1ab2740c7f2f89f6"],
    [
        "test/contracts/values/address/__init__.mojo",
        1,
        "94abf1d253c8b5b98c03c073a5958bdd5e6eb465505d8feea8814d43c93bbcef",
    ],
    [
        "test/contracts/values/address/address.mojo",
        2,
        "3d44ea6caf2c822415ecb476000083a11a35c8870ad7bc8dc5e82589d14808d1",
    ],
    ["test/contracts/values/address/address.rs", 3, "39516eb260da35f50c60af8be965f977b796a5add51810f5981564bcba6d5276"],
    ["test/contracts/values/pairs/Counts.cs", 4, "bd9d31df7081c1f54f0299b362f335affbabb2bd61f843f73b23e95fd6862294"],
    [
        "test/contracts/values/pairs/__init__.mojo",
        1,
        "94abf1d253c8b5b98c03c073a5958bdd5e6eb465505d8feea8814d43c93bbcef",
    ],
    ["test/contracts/values/pairs/count.mojo", 2, "02718b766e1a50a4711d9627ebdf9815e6e3a67a95dfd23f5d27d78d15a3769a"],
    ["test/contracts/values/pairs/count.rs", 1, "a2845f6eaf9460d9ba1b1f80688dbbd5016b63c1568fcae1591b9f1faa42ef78"],
];

// LLD 16. Each row names a path, core team decision, measurements and shared tests.
checkTargetFiles(root, [
    {
        path: "common/src/text/whole.csharp.ts",
        decision: "Claude and Ada, 1 January 2027, A-3889. Selects joined and decode of platform:text.",
        measurements: "Joining with NativeAOT: one Concat 5.5 ns each piece, += 5,356 ns each piece at 20,000 pieces.",
        tests: "test/contracts for join and UTF-8",
    },
    {
        path: "common/src/text/builder.csharp.ts",
        decision: "Jeswin, 1 January 2027. A private builder per target, no public type. Ada, A-3882.",
        measurements:
            "20,000 appends of 1 to 22 characters with NativeAOT: 5,356 ns each with +=, 3.4 ns with StringBuilder.",
        tests: "test/contracts for join, UTF-8 and readline",
    },
    {
        path: "packages/json/src/sink.csharp.ts",
        decision: "Jeswin, 1 January 2027. A private builder per target, no public type. Ada, A-3882.",
        measurements:
            "20,000 appends of 1 to 22 characters with NativeAOT: 5,356 ns each with +=, 3.4 ns with StringBuilder.",
        tests: "packages/json/test/cases/construct.ts and errors.ts",
    },
    {
        path: "common/src/collections/buckets.js.ts",
        decision: "Claude and Ada, 29 December 2026, A-2851. Map keys to stable row numbers in the engine.",
        measurements:
            "The engine holds only keys and indices. Common owns values and insertion order. Common LLD, Collections.",
        tests: "test/contracts/classes/map/use.ts and test/contracts/classes/set/use.ts",
    },
    {
        path: "common/src/collections/seed.csharp.ts",
        decision: "Claude, 31 December 2026, Lena 008. Use the CLR ordinal hash on the borrowed text.",
        measurements:
            "countedWords fell from 11.6800 to 3.3990 times handwritten under load with the CLR process hash.",
        tests: "test/contracts/classes/map/use.ts and compilers/csharp/test/runtime/services.test.mjs",
    },
    ...["mojo", "rust"].map(target => ({
        path: `common/src/collections/seed.${target}.ts`,
        decision: "Claude and Ada, 29 December 2026, A-2851. Select the process seed and common block reader.",
        measurements: "One seed per process, fixed seed in evaluation. Mix four UTF-8 bytes per step.",
        tests: "test/contracts/classes/map/use.ts and test/contracts/classes/set/use.ts",
    })),
    {
        path: "common/src/patterns/search.js.ts",
        decision: "Claude and Ada, 29 December 2026, A-2851. Use the Unicode engine after common grammar validation.",
        measurements:
            "Two offsets per capture including the full match. Validate each participating boundary in the adapter.",
        tests: "test/contracts/common/patterns.ts and test/contracts/library-classes/pattern/use.ts",
    },
    {
        path: "common/src/text/scan.rust.ts",
        decision:
            "Claude and Ada, 31 December 2026, Lena 015. Borrow the original UTF-8 inputs for search and comparison.",
        measurements:
            "cuts 53.68 to 10.44 times hand, largeCut 384.18 to 1.07, compared 42.75 to 2.79. No additional allocations in these three operations.",
        tests: "test/contracts/language/text/paired.json and compilers/rust/test/cost/cost.test.mjs",
    },
    {
        path: "common/src/text/scan.csharp.ts",
        decision:
            "Claude and Ada, 31 December 2026, 93fff2fce2 and Lena 015. Use ordinal suffix search for all patterns and scalar comparison over borrowed spans.",
        measurements:
            "Generated to handwritten ratios on Linux x64 fell from 30.7947 to 15.9511 for cuts and from 495.8163 to 1.9585 for largeCut. The scalar comparison moved from 20.9955 to 2.1980 under load.",
        tests: "test/contracts/language/text/positions/successive-forward-searches.ts and compilers/csharp/test/command/native.test.mjs",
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
