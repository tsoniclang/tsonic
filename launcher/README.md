# tsonic

The command `tsonic` starts the compiler of a target for the language [Tsonic](https://github.com/tsoniclang/tsonic). It contains no compiler.

```sh
npm install --save-dev tsonic @tsonic/javascript
npx tsonic js new
npx tsonic js build
```

`tsonic js build` starts `tsonic-js build`, with the same arguments, input, output and exit code. Without this package, `npx tsonic-js build` does the same.

The program `tsonic-TARGET` is taken from `node_modules/.bin` of the current folder or of a folder above it, and otherwise from the search path. If there is none, the exit code is 2.

| Target | Package |
| --- | --- |
| `js` | [`@tsonic/javascript`](https://github.com/tsoniclang/tsonic-js) |

The [handbook](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/README.md) describes the language and the commands.

Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests.

## License

See [LICENSE](LICENSE).
