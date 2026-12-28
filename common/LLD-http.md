# HTTP, fetch and WebSocket

## 1. One HTTP/1 client

Use the network layer of LLD-network. A client has two independent
directions. Write the request using `outgoing` and `Payload` in
`common/src/network/write.ts`. A node request is a writable stream.
Fetch and the WebSocket opening request provide a sequence or no body.
Neither sender waits for the full response to start writing. A receiver
may see a final response before upload completes.

`common/src/network/client.ts` owns the one response loop. Take a
connection, the request method and an optional observer. Use one
response decoder with the common field limit. Drain complete heads
before reading another block. On a read notify the node idle clock.
Before a final head, end of input is a socket hang up for node and a
premature end of the HTTP message for fetch. Forward informational
heads in order to the node request while it lives. Fetch and the opening
handshake discard those heads. Use the decoder's classification after
each head. A protocol switch is final. Hand the final head and the
same decoder to the caller once. All bytes already read beyond the
head stay in that decoder, including the first upgraded frame.

The node observer holds the request weakly. Never keep the request
alive across an await through its reader. Keep the node lease, timeout,
reply subscribers and duplex handoff on that side. End the exchange
once on read failure. A detached reader cannot publish a reply.

The fetch adapter owns the upload task until body completion, upgrade
or cancellation. Check the upload error at final head delivery and
again on read failure. The first upload failure before the final head
wins. A later upload failure retires the connection. Reuse requires a
completed upload, persistent framing, a complete response and no extra
bytes. Never return an upgraded socket. On failure abort the connection.

For server replies read epoch milliseconds from `common:date/zone`
and format the Date field with `common:date.httpDate`. Do not add an
HTTP clock or a second calendar conversion.

Joint cases include a split head, several heads in one block, 100 and
103 followed by a final response and body, 101 plus frame bytes, CONNECT,
HEAD, early EOF, a rejected upload before and after the final head,
listener removal during a notification, timeout, abort and socket reuse.

## 2. Fetch byte storage and form data

A Blob keeps one immutable byte list in `Shared` and two uint32 bounds
in that list. The first constructor copies a borrowed slice once. Text
encoding and body collection can transfer their owned bytes directly.
Normalize the media type at construction, including a slice's separate
type. Use the existing signed slice bounds relative to the current
view. Only after clamping add the parent offset. An empty range is valid.
The resulting end cannot exceed the original list count.

A read produces independent bytes. A stream owns a copy of the range
and yields nothing for an empty range. File keeps its Blob, name and
last-modified time. Form data stores either text or a Blob per field.
Take an explicit snapshot before multipart expansion or user callbacks.
No platform byte store, handle allocation API or byte-range API remains.

Public copy change under part 24 §8 and part 3. Blob and File now
implement `Copyable`. Their storage handle and the internal Field have
the same rule. Taking a loan needs no copy. Storing a second owner
requires `copy(value)`. A transfer still uses `move(value)`. The byte
list is never duplicated by a copy of the owner. A release cannot be
hidden in an implicit copy.

Joint cases cover mutation after construction and after reading, nested
negative ranges, reversed bounds, an empty stream, a stream outliving
its original owner, media type normalization, UTF-8, repeated fields,
replacement order, copying and multipart iteration over a snapshot.

## 3. Agents and reuse

A default request and `globalAgent()` on one executor share one
`Manager` in `common:network/agent`. Use `platform:loop.slot`. An
explicit agent has a separate manager. Validate options in the node
provider. The global policy enables keep-alive, a one second initial
delay and a five second idle timeout. The explicit default has neither
keep-alive nor an idle timeout. Honor the agent's total, per-origin and
free limits and its selection order. Use the shared Pool in LLD-network
§7. Fetch uses that module's separate fetch pool. No provider stores
descriptors in a second idle list.

Each lease reserves one place before opening a connection. Count both
opening and established connections against the active limits. Wait on
the manager's shared waiters when full. Give a reservation a nonzero
identity that is never reused. Refuse exhaustion. Checkout by the
length-delimited host and port key. On a miss evict enough idle entries
for the active count. Attach the connection to its reservation before
waiting for connect. Release that same reservation on failure or
cancellation. Record option changes made while connecting and apply
them to the connected socket.

On release take the reservation once. Wake waiters even on failure.
Return the connection only after a reusable exchange under keep-alive.
Make room for the remaining active count before returning a connection.
Leave an upgraded connection with its new owner. Otherwise abort it.

Destroy detaches the active list under a lock. Outside the lock clear
idle entries, abort each detached connection including pending connects
and wake the waiters. Complete cleanup even when one close fails. A
late release sees no matching identity. It cannot repopulate the idle
pool, close a replacement or change a new reservation. A new request
may use the same agent. Do not hold a guard over suspension, pool
operations, closing a connection or waking waiters.

Joint cases cover shared and private agents, per-key blocking,
cross-key eviction, FIFO and LIFO, expiring idle entries, destruction
during connect, a late release after destruction, a failed checkout,
a closed peer, handoff on upgrade and cancellation while waiting.

## 4. WebSocket wire bytes

Request sixteen system bytes through `common:random.fillRandom` for
each opening nonce. Use the WebSocket accept computation in
§7. Use the §1 request and handoff. Pass the
bytes past the 101 response into the frame decoder exactly once.

For each outgoing text, binary, pong or close frame, obtain an
independent four-byte mask from the same system source. A client
sets FIN and the mask bit. Leave the reserved bits clear. A control
payload cannot exceed 125 bytes. Encode length through 125 directly,
through 65535 in two bytes after 126, otherwise in eight bytes after
127. Emit multi-byte values most significant byte first. A list length
fits in 32 bits so the top four bytes of the longest form are zero.
Reject total size overflow before reserving a byte list. Write the key,
then XOR byte i with key i modulo four. Never change the input.

Collect and mask bytes before publishing a queue entry or changing the
phase. A failed mask cannot publish a partial frame or begin a close.
Account only application payload bytes. Keep one pending pong, send
queued data before close and wake a writer outside the queue guard.
Arm the close deadline before publishing the closing state. For a close
during connect abort outside the guard. Clear the deadline outside
the guard too. Receive rejects masked server frames, invalid reserved
bits, non-minimal lengths, illegal fragmentation or controls, invalid
text and messages over the existing 128 MiB inbound limit.

Joint cases include all four length transitions, empty and maximum
control frames, fresh masks, unmodified caller bytes, interrupted reads,
invalid UTF-8, an immediate upgrade frame, independent close and ping,
failed system bytes and a close before opening completes.

## 5. WebSocket lifetime

Queue opening on the executor's microtask queue so the caller can
attach listeners first. Give the single socket task to
`common:tasks.background` under part 9. Keep its stop function only
while connecting. Closing before the queued start suppresses the
handshake. Closing during it takes and calls that function once outside
the guard. Abort the connection and queue the failed-opening event
even if cancellation fails. Do not wait for name resolution
to observe a closed socket.

On opening, discard the stop function without calling it. From then
on the connection, the §4 deadline and the peer's close determine
when to end. Keep the writer as a named child of the socket task.
A write failure aborts the connection and wakes the reader. A reader
failure releases the writer. Never make the socket the owner of its
own task and never have a task cancel itself on completion.

Publish CLOSED once. Take the deadline and any remaining stop function
out of the lock, retire the deadline, abort the transport and end the
listeners outside it. Report cleanup failures through the ordinary
reporter. Emit at most one error notification and one close notification
in that order. Keep listener failures separate from frame decoding.
The joint run covers close before start, close while opening, close in
onOpen, failed registration, concurrent failures and a clean close
while writes are queued.

## 6. End the node reader with its source

Start `receive` as a standalone task call under part 9. The reader
holds the exchange and only a weak request while it waits. The last
request owner closes an unanswered exchange on release. This wakes
the initial connection wait or aborts the active wire. An outstanding
`response()` wait counts as a request owner. Once an input is published,
its message may outlive the request. Leave the wire with that message.
A switched protocol already ended its exchange. A read error after
close must not deliver a second failure. There is no independent reader
stop function, task slot or timer. Check release before the first
write, while connecting, during an informational callback, during
`response()` and while reading the handed-off body. Under the result
guard, check only whether an input has been handed off. Release the
guard before ending the exchange or notifying listeners. If the last
request's drop fails, send the failure once to common:tasks.uncaught.
Never retry the exchange end, report through a released listener or
let an error escape drop. Explicit operations retain their error paths.
Test an unanswered request with a failing close listener and a request
whose response still owns its input.

## 7. WebSocket opening proof

The only digest here is the accept value for the protocol opening in
[RFC 6455 §4.1](https://www.rfc-editor.org/rfc/rfc6455#section-4.1).
Give `common:network/accept.webSocketAccept` the exact base64 key sent
in the request. Append the protocol GUID as text. Take SHA-1 over
these ASCII bytes, then use the existing padded base64 encoder on the
twenty result bytes. Require the same value in exactly one accept
field. This check establishes protocol agreement. It does not verify
the peer's identity.

Keep the digest private to this operation. Follow
[RFC 3174 §§4–6](https://www.rfc-editor.org/rfc/rfc3174#section-6.2).
Append one set bit, zeros and the original bit count in eight bytes.
Count padding in uint64. Use big-endian words, a circular sixteen-word
schedule and wrapping uint32 arithmetic. The opening needs no crypto
provider or target call. Include the RFC 6455 §1.3 example, an altered
key, duplicate accept fields and a wrong digest in the joint run.

## 8. Fetch content decoding

Use the common Compression cursor for each recognized content encoding
in reverse order. Map accepted labels to the closed `Format` type of
`common:compression`. Build Gzip, Deflate or Brotli once per accepted
label. Select Raw from the first deflate chunk. Preserve the input stream unchanged for an unknown
coding. Skip identity. Start a cursor on the first nonempty chunk. For
deflate select deflate-raw when the low four bits of the first byte
differ from eight. Gzip accepts successive members. Brotli and deflate
do not. Give each chunk to the cursor once. Drain through null before
asking for the next chunk. At end send an empty final input and drain
through null again. Return an empty stream for an empty source.
Keep the cursor inside the sequence. On cancellation close its input
and release it without further reads. Check chained encodings, raw
deflate, adjacent gzip members, a split header, empty input, cancellation
and a truncated final chunk in the joint run.

## 9. Fetch integrity

`common:network/integrity` supplies only the SHA-256, SHA-384 and
SHA-512 digest needed by fetch. The provider still parses the metadata
and selects the strongest recognized algorithm. Collect the decoded
body once. Lend its bytes for this synchronous calculation. Compare
the padded or unpadded base64 values in their existing normalized form.
Return a fresh readable response on a match and fail on mismatch.
Do not load the public crypto provider.

Use [RFC 6234 §§4–6](https://www.rfc-editor.org/rfc/rfc6234#section-6).
Use the same big-endian padded word reader and output byte order as §7.
The byte length is uint32. Count bits and rounded block positions in
uint64, including the mandatory one bit. The upper eight length bytes
of a SHA-384 or SHA-512 block are always zero. No padded copy of the
message is needed.

Use the eight prescribed initial words for each digest. Keep a
sixteen-word schedule. The shared round function works on uint32 for
64 rounds or uint64 for 80. The rotations, logical shifts, constants
and wrapping additions must all use the selected width. SHA-384 takes
six final words with its own initial state. The other two take all
eight. Never use a SHA-512 prefix with the SHA-512 initial values as
SHA-384. Reject an unknown width. Joint cases include published empty
and abc vectors, lengths 55, 56, 63, 64, 111, 112, 127 and 128, mixed
metadata strengths and a one-byte mismatch after decompression.
