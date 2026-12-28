# Mojo platform operations

## 1. Demand

Start with zero operations. A supplied operation requires a checked call
from common code, a public library or a compiler provision. A forwarding
name from an earlier catalogue supplies no evidence. Do not implement an
operation the language already supplies. The caller owns policy, selection,
formats and state. Where ets reaches a machine operation, use the narrowest
existing contract or require a new contract with the caller's reason.
Document the native form, evidence, errors and ownership before adding
the supplier. If no checked implementation exists, leave it open.
