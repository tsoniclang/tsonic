# Tsonic compiler guide

Write a function in Tsonic, inspect the decisions the frontend made about it, then call the generated JavaScript from Node.

**[Start with a pixel →](examples/README.md)**  ·  [Browse examples](guide/examples.md)  ·  [See what has been verified](guide/rebuild.md)  ·  [Read the language specification](../spec/current/README.md)

## What you get

```text
                         @tsonic/host                   @tsonic/javascript
UTF-8 sources ──────┐
module identities ──┼──▶ checkSource ──▶ CheckedProgram ──▶ emitJavaScript
roots and limits ───┘         │                │                  │
                              │                │                  ├── ESM files
                         input issues     source reader           ├── exports and bindings
                         diagnostics      selected operations     └── optional launcher
                         limit report     scopes and exits               │
                                                                    file publisher
                                                              files + manifest.json
```

**The frontend returns a decision about the whole project.** On acceptance you can see, for example, which field a call can write, which overload won and which owners leave scope on a return. All of this is available in memory before any JavaScript is written.

**The JavaScript target produces a Node ESM project.** Choose an application with a launcher or a library with named entry points. A JavaScript caller follows the manifest to pass a value, a cell or a location. The compiler itself can now take this route and reproduce its own output.

## Choose a path

| I want to… | Start here | Take away |
| --- | --- | --- |
| Build something small | [A pixel from source to Node](examples/README.md) | Two source files, a reader, a caller and expected output |
| Write Tsonic | [Values and control flow](guide/language.md) | Modules, names, scalar rules, unions, narrowing, branching and loops |
| Design reusable APIs | [Calls, types and specialization](guide/types.md) | Methods, overloads, generics, interfaces, operators, constants and fixed storage |
| Understand a writable result | [Ownership and origins](guide/ownership.md) | Borrowing, replacement, partial moves, views and closures |
| Manage lifetime and failure | [Resources and suspension](guide/resources.md) | Cleanup, exceptions, shared handles, workers, tasks and sequences |
| Inspect an accepted program | [Frontend API](guide/frontend.md) | Project inputs, diagnostics, limits and a context-aware reading recipe |
| Integrate with JavaScript | [Node ESM](guide/javascript.md) | CLI, in-memory API, physical arguments, representations and publication |
| Bind an external operation | [External contracts](guide/providers.md) | Exact declaration text, effects, unsafe obligations and provider evidence |
| Explore a specific feature | [Example catalog](guide/examples.md) | Nineteen source projects with entry points and reading notes |
| Explore the compiler source | [Tsonic in the compiler](guide/compiler-source.md) | Compile-time columns, bounded tables, union results and cleanup |
| Reproduce the compiler | [Rebuild and verification](guide/rebuild.md) | Commands, measured outputs and remaining checks |
| Check a specific result | [All 52 JavaScript cases](guide/verification.md) | Examples, controls, performance and known limits |
| Change the compiler | [Source organization review](architecture/source-review.md) | File sizes, responsibility boundaries and import analysis |

## Scope

The current endpoint is **JavaScript on Node**. The emitted compiler reproduced **227 files** across four generations on the documented inputs. That is evidence for the compiler build. The [verification record](guide/rebuild.md) separates this from application behavior, negative cases, performance and release gates.

The examples use Tsonic semantics with familiar TypeScript spelling. Code marked **expected** describes the contract. The separate [decision index](../spec/current/README.md#decision-index) is the normative map of 56 language decisions and their interaction cases. Dynamic `dyn` dispatch is outside this guide's implementation scope. CIL and Mojo are later targets.

[Repository home](../README.md) · [Implementation plan](../spec/current/PLAN.md) · [Engineering policy](architecture/workspace-agent-policy.md) · [JavaScript repository](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/README.md)
