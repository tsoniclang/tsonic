# 8a. Dependencies and native inventory

## Dependency inventory

`test/architecture/dependencies.test.mjs` checks [HLD §9](../HLD.md#9-dependencies).
Use the same workspace and providers as the build. Restore the compiler,
SDK inspector and ordinary application with providers in isolated
directories, without restoring into the actual providers. Read the SDK
assets of every project including project references. Report every
framework, package, download and project, with its identity and version.
Check all runtime targets. Record the SDK and compiler references used
for the metadata inspector. Match known Microsoft SDK components by
exact id. A new package needs an ownership decision even if the package
requesting it has already passed.

Walk installed manifests from the bootstrap and provider roots through
their resolved dependencies. Include the build tools at the roots, follow
each installed version once and report missing required inputs. Include
native assets and explicit imports, even when absent from NuGet. Print
the complete inventory before failing on every unknown dependency.
The shared and JavaScript builds may use their pinned TypeScript 6.0.3
as a development tool only. No runtime import is permitted.
Test indirect violations and misleading prefixes with synthetic data.
Use a clean project owned by the test. Never apply this inventory as a
restriction to a user's own project or their packages.

## Hand-written native files

Call the compiler's shared `checkNativeFiles` on tracked files and
new sources, including tests. C is forbidden. Hand-written C#, Rust or
Mojo needs approval from Jeswin, Claude and Ada before adding a file or a
function. State why neither ets nor the target library can supply it.

Keep two independent lists in `test/architecture/native.json`. Every
`approved` row gives the path, lines, SHA-256 and core decision. It
starts empty. The literal `remaining` rows give paths, lines and SHA-256
of the 28 December inventory. These files are unapproved. Only removals
are permitted until an individual decision. Compare both sets with the
checkout, including content and file type. Never derive expectations in
the test. Generated compiler output outside the repository is excluded.
Do not publish with any remaining native input in the shipped package.

### Native handles

Reject generated calls to DangerousAddRef, DangerousGetHandle or
DangerousRelease, including copies of helpers. Check ownership on the
actual package links under [part 6 §19](06-bindings.md#19-native-owner-lifetime). Name checks alone do not prove
lifetime. Include a closed input and a file and socket each held by an
earlier lease.

Run one installed batch across the affected library modules. Include nested cleanup catches, worker calls,
runtime names and the embedded reader. Share runtime declarations per profile and isolate each case's sites and products.
