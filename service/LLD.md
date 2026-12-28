# Platform service

## Package boundary

Follow shared part 21 section 12 and the [author tool](../host/HLD.md).
C# and Mojo pin one installation of `@tsonic/service` at 0.3.0. It supplies
`service:`. Rust and JavaScript do not depend on it. This package never
imports common. One checked Rust project supplies the public operations.
Keep the generator independent of the platform. Its checked export and
failure plans govern the readers, signatures, lifetimes and errors.

## Selection

Keep the platform selection in this directory. In `selection.mjs` select
`clock.now`, descriptor `readAt`, `writeAt`, `readSome`, `writeSome`,
`statFile` and `waitReady`, and file operations `statNumbers`, `readLink`,
`removeFile`, `removeFolder`, `removeTree`, `rename`, `createLink` and
`createDirectory`, `changeOwner`, `accessPath`, `changeTimes` and
`fileSystemNumbers`. Add `process/native.terminal` with a fixed optional
result. Also select file open, statFile, truncateOpen and syncFile.
Use the two checked branches of changeMode described below. Select read,
write and waitReady from io and standard, close and detach from bridge/io.
The source paths are relative to the Rust producer.
Use the same roots for checking the emitted export list. The separate
[network selection](../platform-rust/network-service.md) in `network.mjs`
serves the network trials until its suppliers pass together.

## Staging

Track the selection, staging code, package manifest and documentation.
The package file list in order is `src`, `tsonic.json`, `lib/linux` and
`lib/macos`. Ignore generated sources and adjacent rules, platform settings
and native artifacts. A development trial can stage one system outside the
repository. It cannot supply a release.

In `stage.mjs` prepare a checked build with the two systems, the two
consumers and the selected platform package identity. Check the roots
against the emitted module and export names. Use the author tool to stage
one system and combine both. Require byte-identical readers, rules and
settings and both native pairs. Check the generated package identity and
version against the tracked manifest. Stage only those generated trees
in a fresh service checkout and write the settings last. Refuse an
existing output. Leave the tracked manifest, producer and generator alone.
Never include selection, staging code, object files or the Rust project
in the installed package.

## Checks

Use the [pair test](../test/contracts/platform/together.mjs) for the clock,
descriptor operations and coexistence with an unrelated library. In
`test/contracts/platform/files.mjs` call the twelve filesystem operations
in a fresh directory. Check link argument order, UTF-8, file identity,
metadata with and without following a link, rename, directory mode and
the original error for absent names. On the same private fixture check
unchanged user and group, access, both timestamps and filesystem values.
For the terminal, exercise an invalid descriptor and an ordinary file.
Use a private pseudo-terminal with known dimensions for a present result.
Keep the independent directory trial and its checks for the complete
pairing of entry names with their kinds independent of enumeration order.
Do not select `directoryEntries` for consumers until this synchronous
reader works outside a task loop. Exercise both the archive and its
companion. Check the tracked selection, rejection of missing or extra
exports, wrong package, incomplete systems and pre-existing outputs before
accepting a release.

## Build procedure

Set the Rust project exports to `roots` imported from `selection.mjs`.
Use the [author command](../host/README.md) to emit the writer manifest,
project graph and Rust sources together. In a clean checkout on each
system import `prepareService` from `stage.mjs` and call it with the
producer directory and a fresh staging path. In the returned `project`
build the archive and companion together with Cargo using the locked
release profile and JSON messages. On the first system pass those
messages to the returned `stageSystem` method. Transfer its `directory`
intact to the second system. Pass the second build's messages and the
first directory keyed by `linux` or `macos` to the second build's
`stageService` method. This places the generated files beside this
design. Keep both directories separate from the producer.

On each system run `node test/contracts/platform/together.mjs SERVICE OUTSIDE NEW_DIRECTORY --with-files --with-terminal`
from the repository root with the service and independently built
outside library. A failure in either form blocks release.

## Portable endpoints

Follow [typed resource leases](../host/LLD.md#typed-resource-leases)
and [the file transfer contract](../host/LLD.md#transfer-of-file-ownership).
The Rust supplier opens each file once and keeps its File in Endpoint.
Use the same service Endpoint on every module boundary. Each consumer
sees a portable slot and turn. No native class crosses the boundary.
Keep the supplier's file lease alive throughout each operation.

In `selection.mjs` declare the ordinary retirement `bridge.io.close` and
the transfer `bridge.io.detach` for this one resource. A stale token
gives EBADF. Both retirements wait for earlier operations. Only detach
hands the descriptor over through a fixed int32 reply. C# adopts once
and closes on failed wrapping. Mojo keeps the service token. Never
detach to borrow a descriptor. Keep descriptor operations independent.

Install private readers under bridge for the selected file and endpoint
operations. Re-export their public names in `platform-rust/consumer/fs.ts`
and `platform-rust/consumer/io.ts`. Dispatch changeMode on the text or
Endpoint alternative in the consumer. Use two private checked roots in
`platform-rust/src/bridge/mode.ts` to call the same Rust operation.
Keep the public parameter names, union and mode unchanged.

Exercise exclusive creation with a mode, missing paths, repeated creation,
both mode alternatives, file status, truncation, sync and I/O. Verify
short replies preserve ownership, successful detach yields a usable file,
and both forms of retirement reject the previous generation. Exercise
both forms of the library before admitting the package.
