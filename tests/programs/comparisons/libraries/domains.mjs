// Independent expectations for the library cases. The source versions and input encodings are in README.md.
function* durations() {
    const units = [
        [1, " ms msec msecs millisecond milliseconds"],
        [1000, "s sec secs second seconds"],
        [60000, "m min mins minute minutes"],
        [3600000, "h hr hrs hour hours"],
        [86400000, "d day days"],
        [604800000, "w week weeks"],
    ];
    for (const [factor, names] of units) {
        const bound = factor === 604800000 ? 2 : 10;
        for (const unit of names.split(" ")) {
            for (let amount = -bound; amount <= bound; amount++) {
                yield { call: "duration", with: [amount, unit], gives: amount * factor };
            }
        }
    }
}

function* versions() {
    // The order in the Cartesian product supplies the rank without any comparison of components.
    const components = [0, 1, 2, 2147483647];
    const triples = components.flatMap(a => components.flatMap(b => components.map(c => [a, b, c])));
    for (const [i, left] of triples.entries()) {
        for (const [j, right] of triples.entries()) {
            yield { call: "compareVersions", with: [...left, ...right], gives: Math.sign(i - j) };
        }
    }
}

// Try each opening independently. An incomplete outer pair can still contain a complete pair.
function firstPair(text) {
    for (let start = 0; start < text.length; start++) {
        if (text[start] !== "(") {
            continue;
        }
        let depth = 1;
        for (let end = start + 1; end < text.length; end++) {
            if (text[end] === "(") {
                depth++;
            }
            if (text[end] === ")") {
                depth--;
            }
            if (depth === 0) {
                return 10 * start + end;
            }
        }
    }
    return -1;
}

function* ranges() {
    let texts = [""];
    for (let length = 0; length <= 8; length++) {
        for (const [code, text] of texts.entries()) {
            yield { call: "range", with: [code, length], gives: firstPair(text) };
        }
        if (length < 8) {
            texts = ["x", "(", ")"].flatMap(token => texts.map(text => text + token));
        }
    }
}

// Search all prefix lengths directly instead of looking at the two neighbors of each word.
function* abbreviations() {
    const names = Array.from({ length: 8 }, (_, i) => i.toString(2).padStart(3, "0"));
    for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
            for (let k = j + 1; k < names.length; k++) {
                const words = [names[i], names[j], names[k]];
                const length = [1, 2, 3].find(n => words.filter(w => w.startsWith(names[j].slice(0, n))).length === 1);
                yield { call: "prefixLength", with: [i, j, k], gives: length };
            }
        }
    }
}

// The port uses bit vectors. Use an edit table here to keep the implementations independent.
function editCost(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (const x of a) {
        const next = [row[0] + 1];
        for (const [j, y] of b.entries()) {
            next.push(Math.min(1 + next[j], 1 + row[j + 1], row[j] + Number(x !== y)));
        }
        row = next;
    }
    return row.at(-1);
}

function* distances() {
    const words = [];
    for (let n = 0; n <= 4; n++) {
        for (let bits = 0; bits < 2 ** n; bits++) {
            words.push([bits, Array.from({ length: n }, (_, i) => (bits >> i) & 1)]);
        }
    }
    for (const [x, a] of words) {
        for (const [y, b] of words) {
            yield { call: "distance", with: [x, a.length, y, b.length], gives: editCost(a, b) };
        }
    }
}

function* evictions() {
    for (let a = 1; a <= 9; a++) {
        for (let b = 1; b <= 9; b++) {
            for (let c = 1; c <= 9; c++) {
                yield { call: "evict", with: [a, b, c, false], gives: 10 * b + c };
                yield { call: "evict", with: [a, b, c, true], gives: 100 * a + c };
            }
        }
    }
}

function* delays() {
    for (let start = 1; start <= 8; start++) {
        for (let factor = 1; factor <= 3; factor++) {
            for (let cap = 1; cap <= 40; cap++) {
                for (let attempt = 0; attempt <= 6; attempt++) {
                    const gives = Math.min(start * factor ** attempt, cap);
                    yield { call: "delay", with: [start, factor, cap, attempt], gives };
                }
            }
        }
    }
}

export const libraryDomains = [
    [
        "libraries/abbrev:abbrev-prefix-middle-three-bit",
        abbreviations,
        56,
        "2cabf6531621c6c540dfe614115289c5c460f98220bb914c508b0e6753e1f292",
    ],
    [
        "libraries/fastest-levenshtein:levenshtein-bounded-bitvector",
        distances,
        961,
        "5e75b200a1f5857b554e03a6048260b65b1b7cfea2cbe867dbd07ca55b870c27",
    ],
    [
        "libraries/lru-cache:capacity-two-lru-get-set-and-eviction",
        evictions,
        1458,
        "2f076d321cdc17615890b248c3e181f2bd09d91d3bcdb082d9aef2d5dadeed16",
    ],
    [
        "libraries/exponential-backoff:saturated-exponential-backoff-delay",
        delays,
        6720,
        "bb227a2d4c71d4236283d25dc00cf3c930f97e35f9cc78289cbbfeda40d9bb49",
    ],
    ["libraries/ms:ms-duration", durations, 519, "93e593ef1cc0d7aec1eef78257675bca53e681626078c4518168a67bdb35fdaf"],
    [
        "libraries/semver:semver-core",
        versions,
        4096,
        "6bd1fae5507588a0a14d3ebc850bf03b29134f6a5f1fe9dfe1ecee78a2f1d3ca",
    ],
    [
        "libraries/balanced-match:balanced-range",
        ranges,
        9841,
        "2370e70e2941b7b03a5b944eb3fe469fb9d38a59004fb3876628c4efdec5aaca",
    ],
];
