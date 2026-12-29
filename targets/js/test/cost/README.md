# Cost of the output

Run the [comparison procedure](../../docs/design/lld/08-tests.md#time-against-javascript-written-by-hand)
after building the frontend and this repository. Each version of each function runs in a fresh process.
Compare the smallest of fifteen measurements per side. All answers are checked.

```sh
node --test test/cost/cost.test.mjs test/cost/pairs.test.mjs
node test/cost/pairs.mjs
```

Pass one or more groups to `pairs.mjs` to restrict the run. The shared inputs cover
`basics`, `lists`, `growth`, `operations` and `waits`. The `depth` group covers calls through
two and twelve native async functions. The local loops, maps, ownership and worker primitives in
`cost.test.mjs` are result and output checks.

## The compiler on its own source

Use two compiler directories with the current interface. Both check and emit the same
`compilers/backend` project. The paths name the folders holding the compiler manifests.

```sh
node test/cost/compiler.mjs path/to/first/dist/compiler path/to/second/dist/compiler 9
```

The default is nine rounds. Alternate which build runs first. Each sample runs in a
fresh process and writes to a fresh directory. A refusal or failed process stops the run.
The table gives the median and range for checking, emission, total time through writing,
and peak resident memory. Historical numbers are in the [measurement log](../../docs/design/measurements.md).
