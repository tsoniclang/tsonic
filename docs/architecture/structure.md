# Source tree and dependencies

Build a compiler and its libraries from one revision of this repository.
A directory describes the owner of a source file. It does not select a
target, install a provider or grant access to an implementation.

## Locations

Paths in the table start at the repository root. Braces list alternatives.
A component creates a directory when it has a file to put there.

| Path | Contents |
| --- | --- |
| `compilers/shared/` | Compiler phases in `src/`, pinned seed and source inventory in `bootstrap/`, local build and generators in `scripts/`, compiler tests in `test/`, package, lock, license and TypeScript settings |
| `compilers/{js,csharp,rust,mojo}/src/` | Writer project, selection, layout, tree, emission and printing, machine operations where needed, and the catalog for selecting runtime files |
| `compilers/{js,csharp,rust,mojo}/command/` | Target implementation of the command |
| `compilers/{js,csharp,rust,mojo}/reader/` | Library descriptions, package readers and native inspectors |
| `compilers/{js,csharp,rust,mojo}/host/` | Host operations for compiling the compiler itself |
| `compilers/{js,csharp,rust,mojo}/runtime/` | Runtime inputs shipped with programs |
| `compilers/{js,csharp,rust,mojo}/build/` | Target declaration, generators and build scripts |
| `compilers/{js,csharp,rust,mojo}/test/` | Local architecture, command, reader, selection, output, runtime, program, cost and self-build checks and their support |
| `libs/common/` | Shared algorithms and public `common:` modules, private helpers, contracts, local tests and generators |
| `libs/modules/{js,node}/{js,native}/` | One package per provider. The first choice names the import prefix. The second selects JavaScript or the native implementation. |
| `libs/modules/{js,node}/test/` | One contract suite for both providers of a prefix |
| `libs/packages/{json,memory,pointers,simd,gpu}/` | Independent library packages |
| `libs/platform/{js,csharp,rust,mojo}/` | The platform bindings used by libraries, including their native source |
| `libs/service/` | Consumer package, staging in `build/` and an independently built Rust supplier in `producer/` |
| `libs/test/` | Architecture checks, cross-library contracts and module clients. Keep language cases together by subject. |
| `cli/command/` | Shared argument handling, package and project selection, settings, messages, output and command contracts |
| `cli/launcher/` | Installed program selection and startup, its types and tests |
| `tools/bridge/` | Checked-program reader and author tools |
| [`tools/design/`](../../tools/design/design/README.md) | Generate missing design signatures and check a compiler against its low-level design and folder table |
| `tools/{build,release}/` | Cross-component orchestration and release staging respectively |
| `editors/` | Editor adapters |
| `tests/{programs,handbook,cost,release}/` | Whole-program comparisons, handbook examples, common timing inputs and installed release checks |
| `docs/{language,architecture,handbook,guide,examples}/` | Language rules, component boundaries, handbook, guides and worked examples |

Each project keeps its design under `design/`. The high-level design is Markdown.
Start at `design/HLD.md`. Link additional subjects from there, one per file in
`design/hld/`. The low-level design is always a source skeleton in `design/lld/`.
Each file follows the corresponding implementation path and gives its signatures
and retained steps. Keep Markdown out of this directory. The HLD names the
public files and permitted dependencies of each module.
The compiler's design owns the checked program and the interfaces exposed to
writers. The command design owns command behavior. Local design paths follow
the corresponding source roots. Local examples and documentation stay with
their writer or library. The handbook is also an input of the website.

## Allowed dependencies

Read each row from the consumer to its inputs. An empty cell grants no
additional dependency. Build and test inputs do not grant production access.
Tests may use the production interface of the part they check. A test of an
internal invariant may inspect its owner's implementation. Integration tests
observe the participating parts through their declared interfaces.

| Consumer | Production inputs | Additional build inputs | Additional test inputs |
| --- | --- | --- | --- |
| Shared compiler | Its own phases and declared host operations | Pinned JavaScript seed, bootstrap host, TypeScript for declarations and generators | Source inventories, language cases, public command import policy, handbook and whole-program observations |
| Shared command | Declared compiler source interface and selected library modules | Target command supplies its host and target operations | Command clients and fixtures |
| Writer and target command | Declared compiler source interface, shared command, own reader, host and runtime catalog, selected libraries | Shared bootstrap and declarations. Native writers can use the JavaScript compiler to build themselves. | Shared cases, command contracts, common cost inputs, target runtime and installed library clients |
| Launcher | Selection settings, installed compiler packages and host executables | Release metadata and declarations | Local archives, installed projects and launch observations |
| Common library | Language operations and declared platform operations | Data generators and their pinned inputs | Platform contracts and language clients |
| Module providers and independent packages | Declared library dependencies, common operations and provider-specific host interfaces | Declaration generation and local package tools | Shared module contracts, provider checks and installed clients |
| Platform bindings | Platform primitives, declared native assets and the selected service where used | Target runtime and packaging tools | Platform contracts and actual service calls |
| Service consumer | Selected artifacts of the Rust producer | Staging, reader and package tools | Installed C# and Mojo clients |
| Service producer | Common sources, Rust platform bindings and runtime | Rust compiler and reader | Producer and consumer agreement |
| Bridge | Checked program and selected writer interface | Compiler and library packages | Installed producer and consumer examples |
| Design, build and release tools | Declared inputs of the operation | Compiler builds, manifests, source packages, host archives and notices as required | Exact inventories and local installation checks |
| Editor adapters | Compiler interface and installed declarations | Declaration generators | Editor and handbook examples |
| Cross-component tests | | Participating builds and fixtures | The compiler, providers, commands and archives under comparison |

The pinned seed and the current JavaScript writer have separate identities.
A writer cannot use another writer to decide program meaning. The source
interface limits both which declarations a writer can read and which values
it can construct. A move preserves those rights, source order, module keys,
package names and archive paths. A checked source path such as
`frontend/platform/strings.ts` is a program input, independent of its
location in the checkout.

The producer is built before staging a service for a consumer. Its Rust
build inputs do not become dependencies of the installed consumer. Choose
the output target independently of the operating system, host machine
and accelerator. Register each target explicitly in the relevant tables.
Examples, test manifests and package names alone confer no authority.

Check every affected consumer, including generators and tests. A component
with its own native inventory checks the entire component. The shared
inventory covers the rest of the checkout, including new unassigned paths.
Preserve approved file contents and decisions when relocating an inventory.

## Source formatting

The private root package owns formatting for the whole checkout. Compiler
and library packages have no dependency on these tools. Run `npm ci` at
the root to install the pinned tools and activate the tracked pre-push hook.
Use worktree configuration when the clone has enabled it. Otherwise use
the clone's local configuration. Installing from an archive needs no Git
configuration. Install the shared compiler's dependencies in `compilers/shared`
as usual.

| Owner | Responsibility |
| --- | --- |
| `prettier.config.mjs` | Select authored `.ts`, `.mts`, `.js`, `.mjs` and `.cjs` files. Keep the exclusions in one list shared by both tools. Use four spaces, a width of 120 and optional arrow parameter parentheses. |
| `eslint.config.mjs` | Use the TypeScript parser and only the `curly` rule with `all`. Require braces for every `if`, `else` and loop body, including a single statement. |
| `tools/build/src/format.mjs` | `npm run format` applies braces before Prettier. `npm run format:check` checks the same files without writing. Root `npm test` runs the full check before the shared suite. |
| `.githooks/pre-push` | Check the code changed from the common ancestor with `origin/main` in each commit tree being pushed. Do not rewrite a commit or the checkout. Report the command to correct a difference. |

Leave the bytes of programs with expected source positions, text fixtures,
expected output, generated tables, seed inputs and reviewed native sources
to their owners. Their tests and approval records depend on those bytes.
Tests that inspect authored source read its declarations or formatted
text. When the source changes, update the guide's quotations to match it.
Keep the same checks of names, positions, arity and diagnostic coverage.
Markdown and JSON contain machine-read examples, manifests and test data.

A file has at most 1,050 lines and a function at most 120, including tests.
The limits account for mandatory braces and line wrapping. Keep one subject
per file, the limit of five inputs with the existing public entry exception,
and the existing folder limits. Group code by responsibility.
