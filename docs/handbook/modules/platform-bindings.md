---
title: "Binding a platform operation"
description: "Choose a platform import, a native file or an archive. Describe a byte buffer, select an operating system and check access through a pointer."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/16-our-libraries.md", "lld/target-access/30-memory.md"]
---

## Choose how to call the operation

Suppose your library fills a buffer from a device. Start with the signature you want callers to see. A Tsonic function can take a writable slice and return the number of bytes filled. Keep a file descriptor, a platform error type or a native address inside the implementation.

| Where the operation comes from | What you supply |
| --- | --- |
| A platform library the target can read | [Import the operation](packages.md). The reader supplies the signature and the facts it can establish. |
| Code you write in a platform language | A [declaration and a rules file](external.md), with a [native file](native-files.md) beside them. |
| A function with a C calling convention in a static archive | A declaration and rules file with a `foreign` entry. Put the archive paths in the package that declares the function. |

For a [source library](writing-libraries.md) with several targets, keep the public types of the common module usable on each target. A private field can hold a platform handle. An exported alias, a public constructor parameter or a returned object with a public field of that type exposes the handle. The compiler reports LINK08 even when both versions of a module expose the same platform type.

## Bind a function in an archive

Here the device library exports `fill_bytes`. It accepts a writable byte address followed by an unsigned 64-bit count. It fills the entire range before returning. It never retains the address, calls back or fails. It accepts a zero count without touching the address.

Put the declaration in `src/buffer.ts`.

```ts sketch
export declare function fill(
    data: mut<Slice<uint8>>,
    capacity: uint64
): void;
```

In the same folder write `buffer.rules.json`. Use the Tsonic name as the key. Give the exact exported symbol in `foreign`.

```json
{
    "fill": {
        "foreign": {
            "archive": "buffer",
            "symbol": "fill_bytes"
        },
        "thread": "any",
        "fails": false,
        "reenters": false,
        "requires": {
            "text": "Keep exclusive access to the full range."
        },
        "inputs": [
            {
                "escapes": "no",
                "writes": ["contents", "none"],
                "byteCount": 1
            },
            {}
        ]
    }
}
```

The first entry of `inputs` describes `data`. The two write outcomes are success and failure, in that order. The `byteCount` value is the position of `capacity`, counting from zero. A value of 1 means the second input supplies the size. The count must equal the available bytes. To fill a smaller range, pass a slice of that size. Start with initialized bytes even when the function overwrites every one.

Use `"thread": "any"` only with evidence that the operation may run on any thread. A requirement on the caller cannot supply missing thread, callback or lifetime facts. State a caller requirement in `requires` and acknowledge it at the [individual call](unsafe.md).

Put both system paths under one key in the library's `tsonic.json`.

```json
{
    "name": "device",
    "targets": ["rust", "csharp", "mojo"],
    "archives": {
        "buffer": {
            "linux": "lib/linux/libfill.a",
            "macos": "lib/macos/libfill.a"
        }
    }
}
```

Ship the files at those paths relative to the package root. Each package owns its archive names. A dependent application imports `device/buffer` without copying this table. For a selected archive the command checks the machine and the definition of the requested function. A missing symbol, a wrong architecture or a file outside the package gives FILE06.

A caller with a two-byte buffer can write the following.

```ts sketch
import { fill } from "device/buffer";

export function main(): void {
    let data: uint8[] = [0, 0];
    unsafe(() => fill(data, 2));
}
```

The archive form accepts fixed-width integers, 32-bit and 64-bit floats and the byte ranges above. The result is a scalar or `void`. Keep callbacks, generic parameters and unwinding out of that interface. If a function returns a status and an actual length, check both before using its output. For JavaScript supply a native file for that target.

## Bind a runtime operation

A runtime key asks the target for an operation whose contract the compiler knows. Use a declared function or type and its ordinary rules. The compiler checks the signature, access modes, type parameters and effects against the key. A spelling such as `linux` on its own has no special meaning. Choose one of `runtime` and `foreign` on an operation.

| Need | Examples of checked keys |
| --- | --- |
| Select the operating system | `target.linux` |
| Get a raw address or a view | `pointer.Pointer`, `pointer.address`, `pointer.cast`, `pointer.view`, `pointer.edit` |
| Allocate uninitialized space | `memory.list`, `memory.array` |
| Run and schedule tasks | `task.spawn`, `task.suspend`, `task.background`, `timer.start` |
| Keep state on a loop or in a process | `loop.slot`, `process.slot` |
| Wait for a resource | `io.endpoint`, `io.ready`, `io.close` |
| Report a host failure | `failure.host`, `failure.detail` |

For example, put this signature in `src/system.ts`.

```ts sketch
export declare function linux(): boolean;
```

Here is `src/system.rules.json`.

```json
{
    "linux": {
        "runtime": "target.linux",
        "thread": "any",
        "requires": "nothing",
        "fails": false,
        "reenters": false,
        "inputs": []
    }
}
```

Import `linux` directly from the module. Use `if (linux())` around the Linux call and put the macOS call in the other arm. The answer is for the system the program will run on. A build for a single system can skip a platform operation used only in the other arm. Both source files still need valid syntax. A portable build needs an implementation on each applicable system. An ordinary Boolean function with the same name leaves both arms subject to the usual checks.

## Use a loan or an address

For a call that only needs an initialized record or slice until it returns, use a loan when the platform reader offers one. Use `mut` for writable storage. The compiler can then check conflicting uses and the lifetime of the loan.

When the reader also offers a raw pointer input, pass a `Pointer<T>` with the exact element type. For example, a socket address may occupy a larger record than the common header expected by the function. Given the live address of that storage, the native header type `sockaddr` and the actual length, the call can use this form.

```ts sketch
unsafe(() => bind(socket, address.cast<sockaddr>(), length));
```

Both element types must be `Plain`. A cast preserves the address and changes the unit of future offsets. It reads no bytes and creates no loan. If the address might be absent, use `p === null ? null : p.cast<uint8>()`.

Check size in bytes, alignment, initialization, the representation of the stored value and permission to read or write before each access. Keep the original allocation alive and stationary until the last use. A cast gives no permission to write through a read-only address. Calls of `read`, `write` and `offset` still need `unsafe`. Free an owned allocation once, with the original type and count.

## Preserve the native error

Check the status as soon as a native call returns. If the platform reports a separate last error, capture it on the failure branch before any other call or cleanup can change it. For example, the Rust operation is `std::io::Error::last_os_error()`.

When the reader recognizes the native error type, throw the captured value with `throw move(error);` for an owned local. The normal [failure and cleanup rules](../errors/throwing.md) apply. The report preserves the message, kind and native code. Only the platform reader can establish the native error identity. A class with the same name or a `nativeError` entry in a rules file cannot grant it.
