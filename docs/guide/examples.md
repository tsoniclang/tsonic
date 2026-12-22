# Example catalog

[Compiler guide](../README.md) / Explore by example

Start with the [local pixel project](../examples/README.md). The nineteen projects below link to a fixed revision of the JavaScript target. Each row gives the exports to select and one behavior to trace. The [example clients](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/examples.test.mjs), [borrowed views](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/borrows.test.mjs), [writable locations](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/places.test.mjs) and [worker tests](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/test/worker-locks.test.mjs) compile source and exercise emitted behavior. See the [verification record](verification.md) for the tested scope.

## Build one project

From the built JavaScript repository, choose an unused output directory. Supply one `--export` for each name in the row.

```sh
node dist/driver.js --out out/levels --library examples/levels.ts --export balance
node dist/driver.js --out out/series --library examples/series.ts --export range --export offset
```

Read the resulting [calling convention](javascript.md#passing-and-returning-locations) before invoking an export. The target README provides [all nineteen commands](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/README.md#build-and-emit).

## Values and storage

| Source | Exports | Follow this operation |
| --- | --- | --- |
| [Pixel](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/tick.ts) | `tick` | A private helper increments the caller's red field. Starting at 41 should produce 42. |
| [Levels](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/levels.ts) | `balance` | The quieter channel is selected once. A tie goes to the right. |
| [Points](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/points.ts) | `shift` | A generic pair copies two points. The returned pair moves along x while the input stays intact. |
| [Column](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/column.ts) | `adjust` | A view stores a writable fixed-array element and later updates that element. |
| [Ramp](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/ramp.ts) | `block128`, `sampleAt` | Render a binary32 block at a static extent. The lookup returns zero for an out-of-range index. |
| [Measurement](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/measurement.ts) | `percent` | Integer and float cases share a JS numeric carrier. Only the integer case receives the mutating clamp. |

## Calls and composition

| Source | Exports | Follow this operation |
| --- | --- | --- |
| [Geometry](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/geometry.ts) | `areaOf` | Equal dimensions produce a square, unequal ones a rectangle. Both reach `Shape.area`. |
| [Transform](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/transform.ts) | `translate`, `scale` | Compare a borrowed callback to a returned closure with a moved capture. |
| [Selector](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/selector.ts) | `amplify` | The selected callable returns a mutable channel field. The exported function receives a cell. |
| [Reader](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/reader.ts) | `total` | A closure acquires a strong handle while another borrows a scalar. Follow the release of the first environment. |
| [Audio](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/audio.ts) | `balance`, `amplify`, `renderBlock`, `sampleAt` | Three modules become one library. The name `renderBlock` re-exports `block128`. |
| [Application](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/main.ts) | `main` via `--app` | Import the pixel class and function, then discard the returned integer. |

Audio requires `examples/levels.ts examples/selector.ts examples/ramp.ts` after its export list. The application requires `examples/tick.ts` after the root.

## Lifetime, failure and concurrency

| Source | Exports | Follow this operation |
| --- | --- | --- |
| [Mix](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/mix.ts) | `mix`, `silence`, `addTrack`, `snapshot`, `samples`, `close` | An operator replaces a shared mix. A retained snapshot continues to describe the earlier samples. |
| [Session](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/session.ts) | `record` | Follow an owner when division fails between argument preparation and call entry. |
| [Reservation](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/reservation.ts) | `start` | A finalizer can replace a pending return with a fresh zero-valued handle. |
| [Meter](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/meter.ts) | `meter`, `observe`, `update`, `read`, `retain`, `close` | Upgrade a weak handle while a strong owner exists. Once the last strong owner closes, expect absence. |
| [Series](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/series.ts) | `range`, `offset` | Advance a lazy sequence or receive a task result through `take`. |
| [Account](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/account.ts) | `open`, `pay`, `available` | Use `--worker`. A guard protects an `int64` balance. Supply BigInt amounts. |
| [Readings](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/readings.ts) | `sensor`, `recordRaw`, `calibrate`, `temperature` | Use `--worker`. A mutex payload can be absent, raw integer counts or a calibrated float. |

### Follow one handle

Assume the Meter functions have been loaded according to their manifest. This example shows responsibility at the JavaScript boundary.

```js
const source = meter(10);
const observer = observe(source);
const second = retain(source);
update(source, 11);
close(source);
console.log(read(observer)); // Expected 11 because second still owns the payload
close(second);
console.log(read(observer)); // Expected null
```

The host must close each strong handle exactly once and keep the handles opaque. For details see [shared ownership](resources.md#shared-ownership), [tasks](javascript.md#closures-tasks-and-sequences) and [workers](javascript.md#dedicated-workers).

[Next · Reproduce the compiler →](rebuild.md)
