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

Both compilers check and emit two projects: the frontend alone, and the frontend with this repository. The numbers come from the comparison of the frontend, which compiles each project three times in a process of its own and takes the smallest time. The table adds both projects. The new compiler is the one that was written by itself.

```sh
cd ../tsonic
node test/comparisons/run.mjs compare RELEASED CURRENT compilers/frontend compilers/backend
```

`RELEASED` is the folder of the package 0.2.0, and `CURRENT` a copy of this repository whose `dist/compiler` holds the rebuilt compiler.

| | 0.2.0 | This compiler | Quotient |
| --- | ---: | ---: | ---: |
| Check, ms | 9,902 | 11,548 | 1.17× |
| Emission, ms | 7,993 | 3,910 | 0.49× |
| Output, bytes | 6,432,119 | 5,450,818 | 0.85× |

The times vary with the load. Two runs on the same day with the revision before gave 1.66× and 1.67× for the check and 0.65× for the emission. In the first of them, 0.2.0 had written the new compiler.

[compiler.mjs](compiler.mjs) measures the larger project in a more careful way: each sample is a new process, the two compilers take turns, and it prints the median and the range for the check, the emission, the whole process and the peak memory. It has no table here yet.
