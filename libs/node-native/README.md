# @tsonic/node-native

Use `js:url` for URL values and `node:url` for file and HTTP conversions. Import the matching globals package for direct `js:` imports. Use `js:timers` for callbacks and `node:timers/promises` for waits.

This package provides the `node:` modules for Tsonic programs targeting
C#, Rust and Mojo. It includes files, processes, buffers and networking.

For example, `import { existsSync } from "node:fs"` lets a program check
a path. Shared code implements the library rules and the selected target
supplies the operating system calls. JavaScript uses `@tsonic/node-js`.
