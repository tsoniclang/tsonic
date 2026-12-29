# Mojo target limits

## Sharing one value across a process

Mojo 1.3 cannot supply the `process.slot` runtime operation. A call
reports `MOJO_LINK` with the message `this target has no safe value for the whole process`.

Each executor must see the same initialized value for a given type.
The value must survive the shutdown of an executor. Mojo's public
global constants are read-only and the private global API returns a
pointer whose lifetime Mojo does not check. A value kept by one
executor cannot meet the process lifetime. The signal service owns
signal handling and does not need this operation.
