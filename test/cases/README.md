# Frontend cases and JavaScript observations

One source can check both stages. The frontend checks the source, diagnostics and exports. The JavaScript suite reads the same fixtures from its paired frontend checkout, emits real modules, imports them and calls the selected exports. See [the case format](../../spec/current/lld/12-cases.md) for modules, resource limits, spans and the release comparison.

## Choosing the tier

| Put a case here | When to use it |
|---|---|
| `corpus/<subject>/<behavior>.json` | A small deterministic example of a language rule, a precise refusal, a boundary or a minimized regression. It should isolate a behavior and run on every change. |
| `extended/<subject>/<behavior>.json` | Cross-feature variants, larger projects and investigations that need many inputs or duplicate a smaller case intentionally. |
| [extended/libraries](extended/libraries/README.md) | Every external project adaptation, including its smallest examples, sources of expected results and license notices. |
| `extended/*.mjs` | Bounded transformations or checks that need the whole corpus. Use the existing reader and comparison functions. |

Keep a short regression in the baseline when an extended case exposes a defect. Derive a minimal standalone language example and keep the external port in extended. Leave prior expectations intact while investigating a disagreement. A failing baseline example stays a baseline issue.

## Running the checks

Build the frontend first. Run these commands from its root. The standard test command includes the first check. The others are explicit.

```sh
node --test test/cases/cases.test.mjs
node test/cases/run.mjs current --extended
node test/cases/run.mjs current --extended modules/indirect-map
node --test test/cases/extended/variants.mjs
```

The CLI selects one tier at a time. Supply a group, a file without its suffix, or a full name such as `closures/capture-write:write-invalidates-capture`. To compare the optional examples with a local copy of the reference package, run `node test/cases/run.mjs released /path/to/package --extended`. An ordinary frontend run has no backend, so its call count stays zero. Run the [JavaScript checks](#javascript-checks) to validate the results.

The variants use registered fixtures with ordinary limits. For a single source, the test adds a Unicode comment and CRLF, shifts primary and related UTF-16 offsets and checks both the exact UTF-8 size and one byte less. For explicit projects, it reverses module insertion order and preserves roots, contracts and maps. Invalid, limited and custom-budget cases keep their original tests. The baseline reader never scans `extended`.

## Adding one example

1. Pick a behavior and a nearby control. State the result before running the compiler. For example, [capture-write](corpus/closures/capture-write.json) puts the same write on either side of the capture and checks both the use and the origin of the invalidated loan.
2. Put the case beside related cases and give it a stable name. Check all observable branches. In a refusal, identify the exact offending expression and any related sites.
3. Run the selected file with the current and reference compilers. Check actual emitted behavior when the program has calls.
4. For a verified baseline addition, run `node test/cases/run.mjs agree` and review every new name. Keep extended examples out of `agreed.txt` and the list of intentional release differences.

## JavaScript checks

From the matching JavaScript checkout, build against this frontend, then run the standard and optional checks separately.

```sh
node --test test/cases.test.mjs
node --test --test-concurrency=1 test/extended/{cases,integers,iteration,publication,suspension}.mjs
```

The second command uses shell brace expansion. The JavaScript test directory documents how to run each file independently.
