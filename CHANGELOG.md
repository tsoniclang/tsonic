# 0.3.0

Tsonic 0.3.0 introduces a new compiler and a newly specified language.
It does not accept programs or settings from the earlier npm releases,
including `tsonic@0.0.84` and `@tsonic/javascript@0.2.0`. Create a new
project and port your program by hand using the [handbook](docs/handbook/start/install.md).

## Install

Install the project command and a backend together. For JavaScript use
`npm install --save-dev tsonic@0.3.0 @tsonic/javascript@0.3.0`. For Mojo
use `@tsonic/mojo@0.3.0` in place of the JavaScript backend. Install the
matching versions of the libraries your program imports. Keep optional
dependencies enabled. Run `npx tsonic check` in the project before building.

The command uses Node 26 from 26.13.1 on Linux x64 with glibc or macOS
13.5 or later on Apple silicon. The Mojo target uses Mojo 1.3.0. Native
programs can run from macOS 11 when their dependencies allow it.
See [installation](docs/handbook/start/install.md) and
[Mojo setup](docs/handbook/mojo/build.md).

## Language and compiler

- A task call used as a statement starts background work. Await the task
  to observe failure or require completion before the next statement.
  JavaScript promises can continue after their owner is released. Mojo
  can close suspended tasks. A background task cannot borrow a local
  that may disappear while it runs.
- Array sizes and static arguments request compile-time evaluation.
  An explicit `comptime` call is optional in those positions.
- The shared checker verifies device calls, barrier participation,
  storage access and feature selection. Kernels do not fall back to
  the CPU. JavaScript reports no devices. GPU execution on Mojo needs
  a compatible Linux device and runtime. macOS has no GPU backend.
- The editor projects public overloads into declarations. The Tsonic
  checker remains authoritative for ownership and compile-time types.

## Libraries

Install `@tsonic/node-js` or `@tsonic/node-mojo` for `node:` imports and
`@tsonic/globals-js` or `@tsonic/globals-mojo` for `js:` imports.
See [host differences](docs/handbook/libraries/modules.md#apple-silicon).

The two targets share typed JSON, vectors and masks, and storage for
programs that initialize their own arrays. Raw pointers and custom
allocators require Mojo. See the [GPU guide](docs/handbook/gpu/first.md)
for device discovery, transfers and kernels.
