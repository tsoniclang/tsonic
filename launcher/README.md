# tsonic

The launcher runs the compilers installed for a project. It requires Node
26.13.1 or later on a supported host. Compiler packages and their host
executables are separate from this package. These instructions describe
the package layout for the next release.

For a new JavaScript project, install the launcher and one backend in the
project folder.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/javascript
npx tsonic help js
npx tsonic new js
npx tsonic check
npx tsonic build
```

The keys in `tsonic.json` select the packages.

| Target | Package |
| --- | --- |
| `js` | `@tsonic/javascript` |
| `mojo` | `@tsonic/mojo` |
| `csharp` | `@tsonic/csharp` |
| `rust` | `@tsonic/rust` |

`new` accepts an optional target followed by `--library NAME` for a
library. With no settings file it can infer the target from one installed
backend. With settings it can infer the sole configured target. Give a
target explicitly when there are several.

Use `npx tsonic build js` or `npx tsonic check mojo` to run one configured
target. Only that backend needs to be installed. Without the target name,
`check` and `build` run all configured targets in order. Both commands
accept `--diagnostics COUNT` after the optional target. They read `targets`
as an array or the keys of an object, in order. For example,
`{"targets":["js","mojo"]}` selects both compilers. The launcher
locates every executable before starting the first one, then stops on
the first failure. An earlier successful build stays in place.

Use `npx tsonic help <target>` for the platform setup and the link to its handbook page.
Run `npx tsonic --help` for the command forms and `npx tsonic --version`
for the launcher's version. Install platform tools and libraries
separately. The Mojo output still requires the Mojo compiler.

The package selects a binary for Linux x64 with glibc. Keep npm optional dependencies enabled. If an executable is
missing, run `npm install --include=optional`. If versions differ, reinstall
from the lock file with `npm ci --include=optional`.
