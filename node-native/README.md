# @tsonic/node-native

This package provides the `node:` modules for Tsonic programs targeting
C#, Rust and Mojo. It includes files, processes, buffers and networking.

For example, `import { existsSync } from "node:fs"` lets a program check
a path. Shared code implements the library rules and the selected target
supplies the operating system calls. JavaScript uses `@tsonic/node-js`.
