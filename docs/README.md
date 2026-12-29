# Documentation

| Document | Contents |
| --- | --- |
| [Handbook](handbook/README.md) | The language: every feature, its restrictions, and how to compile |
| [Installation](handbook/start/install.md) | Install the command and one or more backends |
| [Targets](handbook/reference/targets.md) | JavaScript, Mojo, C# and Rust |
| [GPU programming](handbook/gpu/first.md) | Launch a kernel and read its result |
| [Specification](language/README.md) | The exact rules, and the decisions behind them |

## Working on the compiler

| Document | Contents |
| --- | --- |
| [Frontend API](guide/frontend.md) | Checking a program from JavaScript or from Tsonic, and reading the result |
| [Example](examples/README.md) | A small program that calls the API |
| [Rebuilding](guide/rebuild.md) | Building the compiler with itself, and recovering the starting compiler |
| [Tsonic in the compiler](guide/compiler-source.md) | How the source uses the language |
| [Design of the compiler](../compilers/shared/design/HLD.md) | The stages, their folders and what each may use |
| [Checking](guide/verification.md) | The checks of the compiler and what each can show |
| [Policy](architecture/workspace-agent-policy.md) | The rules for work in these repositories |

The site [tsonic.org](https://tsonic.org) shows the handbook. Its samples are checked with `tests/handbook/handbook.mjs`, as the [README](../README.md#build-and-test) shows.
