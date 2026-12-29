# Module programs

Each entry runs its main function. The other functions check calls and
field access when the compiler reads the module. They do not exercise
external hosts at run time.

## Operations reached through a public owner

These 21 entries take private provider inputs. The final row is an
automatic release. The program uses the public operation in the right
column. This does not establish that every internal callback ran.

| Module | Internal operation | Public operation |
| --- | --- | --- |
| js:abort | AbortSignal constructor | AbortController and AbortSignal.abort |
| js:events | Event.deliver and EventSubscription constructor | EventTarget.dispatchEvent and addEventListener |
| js:fetch | Blob.prepare, FormData.prepare, Request.prepare | FormData.append with a Blob, Response with FormData, fetch with a Request |
| js:streams | ReadableStreamDefaultController, WritableStreamDefaultController and TransformStreamDefaultController constructors | ReadableStream, WritableStream and TransformStream supplied with their source, sink and transformer |
| js:streams | ReadableStreamDefaultReader and WritableStreamDefaultWriter constructors | getReader and getWriter |
| js:streams | WritableStream.pipeFrom and TransformStream.pipeFrom | ReadableStream.pipeTo and pipeThrough |
| js:timers | Timer constructor | setTimeout, setInterval and setImmediate |
| node:child_process | ChildProcess constructor | spawn |
| node:http | Agent.select and IncomingMessage constructor | request with its options and server request delivery |
| node:http2 | ClientHttp2Session and ClientHttp2Stream constructors | connect and request |
| node:http2 | ServerHttp2Session and ServerHttp2Stream constructors | createServer and stream delivery |
| node:fs | FileHandle.release | openSync returns an owner with automatic cleanup |
