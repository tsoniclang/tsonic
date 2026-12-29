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
| `tools/{design,build,release}/` | Design comparison, cross-component orchestration and release staging respectively |
| `editors/` | Editor adapters |
| `tests/{programs,handbook,cost,release}/` | Whole-program comparisons, handbook examples, common timing inputs and installed release checks |
| `docs/{language,architecture,handbook,guide,examples}/` | Language rules, component boundaries, handbook, guides and worked examples |

Keep each part's high-level and low-level design under its own `design/`.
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
