# Network service library

## Public classes and private records

Follow [N1 and N2](LLD.md#n1-network-records-and-name-service),
[the network contract](../../../common/design/LLD-network.md#63-contract-records) and
[the author tool](../../../../tools/bridge/design/LLD.md#source-classes). The direct Rust program
keeps its original calls. The installed service provides the same ordinary
`network/types` source. Keep the conversions in `src/bridge/values.ts` shared.
An address record contains family, text, port and scope. A datagram result
contains one such address and the count. Convert through the public constructors
and preserve a null peer, null packet, empty name, zero count and every scope bit.

Use ordinary producer modules in `src/bridge` and consumer modules in
`consumer/network`. Select the existing `scopeIndex` and all socket functions
without class conversions from their original modules. Place those readers at
private paths and re-export the unchanged operations from the consumer modules.
Keep the conversion readers private too. The package selection in
[`libs/service/build/network.mjs`](../../../service/build/network.mjs) gives the producer roots and the author settings for
resolution and sockets separately. Both use the same source classes. Sockets
also require the installed `io` reader with its one checked Endpoint resource.

## Operations

Resolution preserves all answers in order and takes no extra system observation.
Reverse lookup preserves the exact pair of returned strings. Pass source and
destination addresses as records. A receive writes into the caller's slice and
returns only the packet metadata. Send passes the original read slice. Keep the
original error and retry behavior. Do not turn an endpoint into a numeric value.

The consumer selects one private operation for each alternative of Option.
Use only that case's data. The two empty alternatives require no argument beyond
the endpoint. Do not add a second numeric tag, a bag of optional fields or a
default action. Rebuild the selected case with its original public constructor
and call the one `network/socket.setOption`. The original supplier owns validation,
leases, behavior and operating system errors.

## Checks

Check the public service against the ordinary signatures. Exercise option
dispatch, null and present values, scope, port and count limits, packet writes
and resolution order with a deterministic supplier. Check the installed modules
with the generated readers. Exercise the real Rust suppliers in a separate
build as they become available.

Run `node test/contracts/platform/network.mjs prepare PROJECT` with an
empty source tree, a staged platform package manifest, Rust target dependency,
Cargo manifest and lockfile. Build that project with the producer command
described in [the handbook](../../../../tools/bridge/docs/handbook/libraries/sharing-a-rust-build.md).
With the combined reader built, run
`node test/contracts/platform/network.mjs verify PROJECT NEW_DIRECTORY`.
The fixture connects producer and consumer conversions directly in the checked
`client/check` root. The test runs that root from the built companion and
separately checks the same caller against the installed generated readers.
It performs no network access.
