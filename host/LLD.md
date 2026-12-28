# Private host services

## 1. Demand

Start with zero operations. A new service needs a real call from a
selected target, an operation that target cannot supply, a checked Rust
implementation and approval for the particular boundary. Keep contracts,
ownership, exported symbols and failures explicit. The presence of
another export never approves the next one. Remove the export when
its final consumer goes away. Shared ets owns formats and policy.
