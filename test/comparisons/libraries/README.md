# Library cases

Each fixture is a small ETS adaptation of one upstream operation. The inputs below define its scope. Run the examples and bounded comparisons from the frontend repository with a released package and a built JavaScript checkout.

```sh
node test/comparisons/run.mjs compare RELEASED CURRENT libraries
node test/comparisons/run.mjs compare RELEASED CURRENT libraries/ms
```

The project clients call both compilers’ output. The present results must also agree with independently calculated expectations. The command verifies those expectations against the recorded upstream results before it compiles the projects. The run needs no downloaded library or network connection.

| Source | Port and input domain | Notice |
|---|---|---|
| [ms 2.1.3](https://www.npmjs.com/package/ms/v/2.1.3), `index.js`, unit dispatch of `parse` | [duration](ms.json) takes a signed amount and a recognized lowercase unit from milliseconds through weeks. Empty means milliseconds. Use −2 through 2 for weeks and −10 through 10 otherwise. Parsing and years are outside this domain. | [MIT](ms.LICENSE) |
| [semver 7.8.5](https://www.npmjs.com/package/semver/v/7.8.5), `classes/semver.js`, `compareMain` | [compareVersions](semver.json) takes two triples of nonnegative int32 components. The bounded run compares all pairs of triples using 0, 1, 2 and 2147483647. It excludes version parsing, build metadata and prerelease ordering. | [ISC](semver.LICENSE) |
| [balanced-match 4.0.4](https://www.npmjs.com/package/balanced-match/v/4.0.4), `dist/commonjs/index.js`, `range` | [range](balanced-match.json) searches a string of up to eight tokens for matching parentheses. The first token is the least significant ternary digit. Encode x, ( and ) as 0, 1 and 2. Pass the length separately to preserve trailing x. Return ten times the opening offset plus the closing offset, or −1 if absent. | [MIT](balanced-match.LICENSE) |
| [abbrev 4.0.0](https://www.npmjs.com/package/abbrev/v/4.0.0), `lib/index.js` | [prefixLength](abbrev.json) finds the shortest unique prefix of the middle of three ordered distinct three-bit words. It compares neighbors using bit masks. Pass the words as integers in ascending order. The reference builds the abbreviation table for their zero-padded strings. Sorting and case folding are outside this subset. | [ISC](abbrev.LICENSE) |
| [fastest-levenshtein 1.0.16](https://www.npmjs.com/package/fastest-levenshtein/v/1.0.16), `mod.js` | [distance](fastest-levenshtein.json) uses fixed-width bit vectors for binary words up to four digits. Each word is an integer and a length with the low bit first. The reference uses an edit table for every pair, including empty words. Longer and nonbinary strings are outside this subset. | [MIT](fastest-levenshtein.LICENSE) |
| [lru-cache 11.5.1](https://www.npmjs.com/package/lru-cache/v/11.5.1), `dist/commonjs/index.js` | [evict](lru-cache.json) uses a mutable receiver, nullable slots and copyable entries. With capacity two, insert keys 0 and 1, optionally read 0, then insert 2. Pack the three final values as decimal digits, using zero for a miss and 1 through 9 for values. The reference uses the two possible eviction histories. No expiry, updates or asynchronous loads. | [Blue Oak 1.0.0](lru-cache.LICENSE) |
| [exponential-backoff 3.1.3](https://www.npmjs.com/package/exponential-backoff/v/3.1.3), `dist/delay/delay.base.js` | [delay](exponential-backoff.json) adapts the delay calculation to an immutable policy with integer saturation. Use starts 1–8, factors 1–3, caps 1–40 and attempts 0–6. The reference caps an exact power. No timers, jitter or scheduling. | [Apache 2.0](exponential-backoff.LICENSE) |
| [walk-up-path 4.0.0](https://www.npmjs.com/package/walk-up-path/v/4.0.0), `dist/commonjs/index.js` | [ancestors](walk-up-path.json) yields a normalized path and each parent through the root. IDs 1–63 encode the leading root bit followed by directory bits. Call the original on an absolute path with one component per bit after the first. No filesystem queries or normalization of relative paths. | [ISC](walk-up-path.LICENSE) |
| [brace-expansion 5.0.9](https://www.npmjs.com/package/brace-expansion/v/5.0.9), `dist/commonjs/index.js` | [expand](brace-expansion.json) yields integer ranges lazily. Try both endpoints from −4 through 4 and steps from −3 through 3. Compare with the original on `{start..end..step}` converted to integers. Excludes padding, nested alternatives, text and escaping. | [MIT](brace-expansion.LICENSE) |

For example, `range(7, 2)` decodes to `()` and returns 1. The reference for an unmatched outer opening is the first opening with a matching close. A search that only counts final depth will miss this case.

Before extending a domain, compare with the pinned package in isolation. For `ms` pass the decimal amount followed by the unit. For `semver` construct two SemVer instances from dotted triples. For `balanced-match` call `range("(", ")", text)` and encode its result. Keep small distinguishing examples in the case file and use a different algorithm to check the larger domain. A port must make its limitations explicit and preserve notices.


## Reproducing the reference values

The source digest covers the exact bytes of the file named in the first table, taken from the stated npm version. The notice beside each adaptation comes from that distribution. The input order is defined in [domains.mjs](domains.mjs) and [sequences.mjs](sequences.mjs). Each row there records the expected number of distinct inputs and a second SHA-256 digest. This digest covers the UTF-8 bytes of `JSON.stringify` on the ordered list of pairs `[arguments, result]`, with no final newline. A generator result is the complete list of items.

When updating a port, run the pinned original over the encoded inputs in a separate workspace, normalize its results as described above, and compare every result with the independent model. Record the digest of the original results. Keep the original packages out of the test runner.

| Source | Inputs | Source SHA-256 |
| --- | ---: | --- |
| ms 2.1.3 | 519 | `e5f0b6a946a9b2b356a28557728410717df54ea2f599edb619f9839df6b7b0e9` |
| semver 7.8.5 | 4,096 | `813b2c185512d30c9b931c2fed8140889d9d7490ceeeedc370da30337dc8ca57` |
| balanced-match 4.0.4 | 9,841 | `180549ef6f34f31e245f3060395dc453a602849558fd6657d11c28509b33347c` |
| abbrev 4.0.0 | 56 | `92f1fd161bdab2f33a468e4849c58d3a1dfe9bba4988e5b3686cdd4c81706caa` |
| fastest-levenshtein 1.0.16 | 961 | `c35592ffede92667e7b645a42d2cabe0158e5f616ca91e3afd34e515f32ae49a` |
| lru-cache 11.5.1 | 1,458 | `ef1e72f6a211cb482016967f0ef4f2d9b7abed98024e0d43fce463a8fd11a018` |
| exponential-backoff 3.1.3 | 6,720 | `ff428341472df66189bc55552bdc1fdcc82414fe67f6ac7a6d085a90cb87e39c` |
| walk-up-path 4.0.0 | 63 | `538108698af3d815aeea020ae4aab322c5ddea0735ed87f64ac3a0825a1cc085` |
| brace-expansion 5.0.9 | 567 | `8d1ea713e1dd03f52783bbceea9d85815a3587134d1936ea16257dea83884f15` |
