# Measurements

What was measured with JavaScript. The other parts refer to the ids.

## 1. How it was measured

- **Version:** Node 26.13.1.
- **Computer:** Linux x64, AMD Ryzen 9 5900X. Other work ran on it at the same time, so small differences mean nothing.
Use the [timing procedure](../../test/cost/README.md) for paired builds and handwritten controls. Figures without preserved inputs are observations only. Reproduce a decision with a retained cost program before relying on its timing.

## 2. Results

| Id | What | Result | Program |
| --- | --- | --- | --- |
| J1 | ordinary and typed arrays | small typed arrays take 30 to 100 times as long to make; large ones are close to each other. The table is in [part 2](lld/02-values.md#5-fixed-arrays). | not kept |
| J2 | a function that gets two kinds of storage | 1.0 ms, with one kind 0.5 to 0.6 ms | not kept |
| J3 | a slice as an input, 200,000 calls with 16 elements | three inputs 1.4 ms, an object 1.6 ms, a copy of the part 4.3 ms, `subarray` 5.4 ms | not kept |
| J6 | 200,000 parts of a text | `join` and `+=` take the same time | not kept |
| J7 | numbers and texts | `String(x)` 100 ns, a `float32` as text 230 ns, reading a `float32` 125 ns, `Number(text)` 45 ns; order by characters 27 ns for 10 characters, `<` 12 ns | not kept |
| J9 | tables of interface values | A literal with `__proto__` takes about ten times as long to create. A table in a field makes a call that sees two to four classes two to four times slower. With eight classes it is faster by a factor of 2.5. | not kept |
| J10 | checks | in place 2.15 ns a round, helper functions in the module 3.18, imported 3.63 | not kept |
| J11 | releases after an error, two owners | 6.1 to 10.1 ns for five forms, close to the noise | not kept |
| J12 | nested closures | 512 inside each other take about 70 % of the default stack | not kept |
| J13 | loops against the same by hand | 0.50 to 2.40 times. The largest is `location`, a call that changes a field through a loan; `dispatch`, a call through an interface, has 2.01. | recorded before the timing probes were consolidated |
| J15 | the release of a chain of nodes with a call inside the other for each node | 1,000 and 5,000 nodes are released. Longer ones end with a `RangeError`: 8,000 in a new process, 100,000 after the engine has compiled the functions. | recorded before the timing probes were consolidated |
| J16 | the release of the output, a loop with a list of pending work | for each node 6.8 to 8.3 ns, with the hook after the rest of the chain 20 ns, and 36 with 1,000,000 nodes; a call for each node 7.0 ns; a loop by hand 4.8 to 6.0 ns | recorded before the timing probes were consolidated |
| J18 | source maps across several Node releases, including 26.13.1 | the table in [part 9](lld/09-source-maps.md#5-cost) | not kept |
| J20 | a choice between 4, 8, 16, 32 and 64 constants, as a chain of `if` and as a `switch` | the same time for numbers (1.8 to 7.3 ns), for tags (1.8 to 8.0 ns) and for texts (1.8 to 10.3 ns, where two runs of one form differ more than the forms). Only before the engine has compiled the function are 64 numbers faster with a `switch`, 8 and not 14 ns, and 16 numbers slower, 7 and not 3 ns. | `node test/cost/cases.mjs number 64 switch` |

## 3. Not measured

- Arrays that are kept: `int64` over the full width, rounding of `float32`, the largest memory and the time of the collector.
- The memory of the pending work in a release of a wide value, such as a list of chains.
- Other engines than that of Node, and other processors.
