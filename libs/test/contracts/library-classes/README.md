# Sections 2 and 7

Each entry in `features.json` is a separate client. Stage its entry file as
`main.ts` at the root of a fresh client package. Apply the listed profile
to the client only. The module profile applies to use, refused and speed.
The two stranger profiles also take `strangerFiles` beside the entry file.
The manifest is a list of inputs and expectations. It runs no commands.

The use and stranger clients must return normally. Check a refused client
at the given source text for the stated reason. In the stranger clients
`/+++/p` is a uint32. Its grammar has no library imports. A dynamic RegExp
still uses the library grammar, including when the prelude is present.
The separate refusal exercises remapping of the grammar's offset.

## Paired workloads

Use the same machine and optimized build settings for both programs.
The generated program needs `node:process` for the clock and output.
Run the corresponding handwritten source as its own executable or
JavaScript module. Each prints elapsed nanoseconds and the hit count.
Compare times only after both totals agree with the manifest.

Every loop chooses one of two prepared inputs from the high bit of a
16-bit recurrence. The odd increment and multiplier congruent to one
modulo four give a full period over 65,536 probes. Both inputs occur
equally often. Local errors both lack host detail.

The AST pair measures access to the results of evaluation. Its native
inputs are the two fixed field counts. No runtime graph is constructed
and this does not measure compiler time. Rust and Mojo compare an
anchored literal by equality. JavaScript and C# use their regex engines.
The host-detail case measures only absence for local errors. The numeric
case asks only whether each of two finite doubles has an exact int32
projection. The use clients cover other values outside the timed loop.

## Unicode 17.0

Stage `text/letter-digest.ts` separately under the language profile with
`node:crypto` and `common:text`. It must return normally. It checks the
digest of all scalar conversions in blocks of 1024. The short context
examples run in `text/use.ts`. Run `node --test text/letters.test.mjs`
with `TSONIC_SHARED` set to the shared compiler root to compare the
compact tables with the pinned Unicode data.
