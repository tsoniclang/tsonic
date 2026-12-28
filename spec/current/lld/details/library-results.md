# Library results

These results belong to the distributed implementations. They are
observable requirements of their public calls. An independent library
chooses its own algorithms and contracts.

## Failure text

| Check | Error |
| --- | --- |
| Required key missing | `The key is not in the map` |
| Lock reentry by its owner | `The lock is already held` |
| Condition and guard belong to different mutexes | `The condition belongs to another mutex` |
| Position from another text | `The position belongs to another text` |
| End before start under the operation’s checks below | `The end is before the start` |
| Empty split separator or empty search text for replace-all | `The separator is empty` |
| Unknown group name or number | `The pattern has no such group` |
| Invalid dynamic pattern or flags | Exact reason of the first mistake from the shared pattern reader, without a host prefix |

Text is a sequence of Unicode scalars. A position keeps its text alive. Each position check compares those scalar sequences by value, including when the texts were  separately. Use full default Unicode 17.0 case mappings without locale or normalization. Trim U+0009–000D, 0020, 0085, 00A0, 1680, 2000–200A, 2028, 2029, 202F, 205F and 3000 at either end.

Patterns use ECMA-262, 15th edition (2024), section 22.2 in Unicode mode, without `v` or annex B. Unicode properties and case matching use Unicode 17.0 on every target. Use the same reader for dynamic patterns and literals. A dynamic pattern may be empty or contain unescaped slashes and line breaks. Read the pattern first, then the flags i, m and s, each at most once. Compare repetition bounds exactly. Limit group depth to 256 and group count to 32767. A literal is already checked. A dynamic error uses the reader's reason even if a native engine would accept the input.

## Observable results

End live map entries in reverse insertion order, skipping holes. Reinsertion
after removal is a new arrival. Detach one entry, advance the cursor, end
its value including descendants, then the retained key even on failure.
Finish that key before selecting another entry. Preserve the latest failure
and continue remaining ends. A set entry owns its key alone. Apply the same
order on clear and whole-table replacement. A removed value transferred to
a caller has no end in the table.

| Operation | Behavior |
| --- | --- |
| Shared, Atomic, Mutex, Weaken, Upgrade, Load, Store, AtomicExchange, CompareExchange, FetchAdd, Lock | Close upgrades atomically at the last strong release before ending the payload once. Apply [atomic orders](../26-public-contracts.md#6-atomic-operations) to each ordered operation. Unlock releases to the next acquisition. Other owners wait. Same-execution reentry including callbacks fails before waiting. No poisoning or rollback. |
| Parse | Match the entire input. D means one or more ASCII digits. Integers take `[+-]?D` including leading zeros. Floats take `[+-]?D(\.D)?([eE][+-]?D)?`. Round once in the requested format, nearest with ties to even, preserving signed zero. Invalid syntax or overflow gives null. `int32.parse("+0010")` gives 10. `int32.parse(" 1")` and `int32.parse(" 1 ")` give null. |
| Unknown, AsText, AsTruth, AsNumber, IsAbsent | Project only the requested kind. Numbers must fit exactly across numeric types, without rounding or coercion. Only floats admit −0, infinities and NaN. Failure gives null. IsAbsent tests the inner absence tag (foreign null or undefined), distinct from an absent wrapper. `Unknown.from(int32(1)).asNumber<float64>()` gives 1 and `Unknown.from(3).asNumber<float64>()` gives 3. For float64 a of 3, 3.5, 1.5 or −0, `Unknown.from(a).asNumber<int32>()` gives 3, null, null or null respectively. |
| Text equality, Compare, Contains, StartsWith, EndsWith | Compare scalar sequences without normalization. Lexicographic comparison gives −1, 0 or 1, shorter equal prefix first. Empty text occurs at every boundary. |
| Find, FindLast, After, Next, Previous, Code | Search inclusively from the given position or start. Last empty match is at end. After skips the matching prefix. Step one scalar forward or back. Code reads the following scalar. Give null when unavailable. |
| ByteCount, CharacterCount, Offset16, At16, FromCode, ToBytes, FromBytes | Count UTF-8 bytes, scalars and preceding UTF-16 units respectively. At16 accepts only scalar boundaries including both ends. FromCode accepts 0–0x10FFFF excluding surrogates. Use strict UTF-8 without BOM processing. Invalid offsets, scalars or bytes give null. |
| Split, ReplaceAll on text | Use leftmost nonoverlapping matches. Keep all pieces including empty ends and gaps. Insert replacements literally without rescanning. No hit gives one unchanged piece or unchanged text. |
| RegExp, Test, Match, Matches | Omitted flags mean none. Search afresh from zero or the given boundary with earlier context visible. Take the first match. Matches searches on request. Continue at the exclusive end, advancing one scalar after an empty match or stopping if already at end. |
| Match and group accessors | Retain the input and half-open ranges, including captures outside the match. Group 0 is the whole match. Nonparticipation gives null for all three queries. An empty capture gives `""` and equal positions. |
| Swap, SwapAll, Rewrite, RewriteAll | Use Match or Matches. Copy untouched spans and tail. Insert literal text or callback answer once per hit. `$` has no special meaning. After an empty hit advance only the search, keeping the skipped scalar for output. `"a".replace(/(a)/,"$1")` gives `"$1"`. Both `"a".replace(/a/,"$&")` and `"a".replaceAll(/a/,"$&")` give `"$&"`. Replacing all `/(?:)/` in `😀` with `-` gives `-😀-`. |
| Divide | Omit captures. Empty input gives `[]` if matched and `[""]` otherwise. Else start piece and search at zero. Seek only starts before end. For an empty match at piece start advance search one scalar. Otherwise emit up to the match and set both starts to its end. Append the tail, including an empty tail. `"a,b".split(/(,)/)` gives `["a","b"]`. `"aba".split(/(b)/)` gives `["a","a"]`. Splitting `😀` on `/(?:)/` gives `["😀"]`. |
