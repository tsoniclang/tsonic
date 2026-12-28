# Shared task declarations

## Selecting the worker

The checked operation described in [One blocking operation as a task](LLD.md#one-blocking-operation-as-a-task)
has the runtime key `task.spawn` on the private declaration in `tasks/blocking.rules.json`.
The declaration alone selects the worker. The public `blocking` function remains an ordinary
async function. Changing the private name does not change which operation the writer supplies.

The key adds no exemption from type or effect checking. Preserve both Sendable bounds,
both ownership transfers, the callback's ownership and native failure handling, and the
separate failure facts for initiation, execution and closing. Check a transferred byte list,
a void result and a failed operation. A mismatch in the callback type or in the worker
failure facts must fail at the declaration.
