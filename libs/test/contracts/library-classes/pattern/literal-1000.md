# One literal and a thousand short tests

Use the identical `literal-1000.ts` client and the pattern profile twice.
Build against `c92baec` for the original and `7b4d19a` for the prepared
program. Use the same versions of the other common modules in both.
The first field is elapsed nanoseconds. Both must report 500 hits.
Trace allocations over the loop alone in a separate instrumented run
with the same checksum. Keep constant materialization and input setup
outside it. Separate test-engine setup from repeated test calls.

The following counts come from reading the portable search. They count
source-level constructions inside this loop. They do not count allocator
calls, backing store growth, elided temporaries or JavaScript engine work.

| Construction | Original | Prepared |
| --- | ---: | ---: |
| Translation and Pattern | 1000 | 0 |
| Alternative | 1000 | 0 |
| Term | 4000 | 0 |
| Work | 2000 | 2000 |
| Hit | 500 | 0 |

The expression has one alternative and four terms. Each hit needs one
attempt. Each miss tries the start, the next boundary and the end.
The previous boolean test also constructed the hit on success. The
prepared boolean test stops at the successful work state. The JS path
uses a separate test operation without capture indices in both revisions.

Compilation is deferred until the compiler supports the new library
contracts. Actual allocation counts and times are unmeasured.
