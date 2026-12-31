# Network, net, dgram and dns

Use the [minimum platform contract](LLD.md#minimum-platform-contract).
Begin at a public export. Keep system operations out of parsing, policy and
value construction. A call into the platform needs a current consumer, an
exact contract and a reason for crossing. A historical declaration supplies
none of these. Use one shared implementation for node: and js:.

## 1. Shared network values and framing

* HTTP incoming heads and outbound fields, fetch headers and WebSocket
  upgrades use common:network/headers. Keep token validation, trailer
  restrictions, case folding, whitespace, status and request lines, and
  length and transfer semantics together. Reject invalid input before
  publication. Headers own exact name and value strings.
* Feed raw bytes into common:network/framing. Its Decoder owns incomplete
  input, field counts and limits. Carry the state between chunks. Do not
  consume beyond a complete message. Keep the ASCII run in the decoder
  module. After a successful head(), Decoder.informational() reports
  whether the decoder returned to startLine. Keep the distinction between
  an interim response and a 101 upgrade in this transition alone.
  Reuse common UTF-8 and one hexadecimal digit and escape module
  from text, network, URI and URL. Do not use a platform parser.
* net.isIP, address classification, block lists, local binding, destination
  lookup and datagram delivery share common:network/ip. Use strict dotted
  decimal IPv4, eight IPv6 groups with one optional compression and a
  dotted tail only at the end. Keep explicit zone validation. Use the
  first longest run when printing IPv6. Canonical numeric text has no zone.
* Store one immutable Address with family, canonical text or exact Unix path,
  port and scope index. Preserve an abstract socket's initial zero. Reject
  invalid path and zone forms before touching a socket. Use a system scope
  lookup only for a validated nonnumeric zone. Resolve literals without a
  host query when the family matches. Preserve system order on host lookup.
  Keep service lookup distinct from numeric printing. No consumer needs
  host calls to access address fields.
* All pure modules import only other common source. There is no second
  parser in a platform package. Move the consumers to the canonical module
  directly. Shared state, waits and handle operations require the checked
  runtime or an explicit typed service at the boundary.

## 2. net

Public address and block-list methods use the common numeric functions.
Keep public argument validation, error strings and the exported shape in
node-native. Bind one chosen local address before each attempt. Race each
attempt only against its own timeout. Cancel and release losing sockets,
retain the winning connection once and retire each server wait on close.
Default family and timeout are per-program values. A family mismatch or
failure before connect must not publish a socket. Shared connection logic
owns partial writes, EOF, shutdown and cancellation, using the common
handle for raw reads, writes, close and readiness. Preserve the difference
between a successful empty read at EOF and a blocked read.

## 3. dgram

Keep bind, peer, queue, listener order and cancellation in ets. Validate the
requested family, multicast arguments and limits before raw socket actions.
A datagram is one owned byte vector paired with one immutable address. An
empty datagram is data. Never split a packet or retry part of one. Transfer
received bytes once to the public buffer. A close retires pending delivery
and suppresses new callbacks. Preserve distinct broadcast and multicast
options and guard against unrelated peer traffic after a disconnect.

## 4. dns

Use the OS for the system host and service lookups required by lookup and
lookupService. Apply ordering, hint validation and projection in ets. The
explicit resolver owns its configured servers, local address, deadlines,
attempts and cancellation. Use the common datagram and stream services.
Match responses by sender, transaction and question. Require bounded name
expansion, checked record lengths and exact typed field consumption. Retry
truncated datagram replies by stream. Never publish partial answers or
silently discard a terminal error. Keep the wire codec, records and state
independent of platform handles. Read the system server list through the common filesystem reader.
No external resolver state or per-field foreign calls.

## 5. Open work and verification

The shared executor, time service, raw handles and authenticated lifetime
are supplied through the common contracts as they become available. Keep
any unbound call open. For each complete group compile the reached modules
together. Later exercise fragmented framing, strict literals, named scopes,
address order, timeout and close races, partial writes, zero-length packets,
malformed and truncated DNS records and the release of losing operations.

## 6. Address, state and socket boundaries

The network types are common values. Address carries text, family (0 for a
Unix path, 4 or 6), port and IPv6 interface index. Packet contains an Address
and the count written to the supplied data. Parse
strict literals before any scope or resolver request. Name service is
limited to an interface index for a nonnumeric zone, host addresses with
system hints in system order and reverse host and service names. Give an
asynchronous request its own inputs. Check the family before dispatch and
reject embedded zeros. Preserve the leading zero of an abstract Unix name.
Only the receiving OS can enforce its exact path capacity.

Use `slot(executor, make)` with one nominal settings type for net defaults.
Select automatic family by default and share the connection attempt
interval until set explicitly. Store the validated value. Each executor
owns one set of defaults. Aliases share a setting, never a global string key.

Use platform:io.Endpoint for both stream and datagram sockets. Opening,
binding, listening, accepting, connecting (including a null datagram peer
for disconnect), endpoint query, half close, socket options
and single packet operations need socket-specific calls. Keep the request
for a connection alive until completion. Closing its task must retire its
own wait. An accept that cannot proceed returns null. A sender that cannot
enqueue the entire packet returns false. A receive without a packet returns
null. Host errors are failures on all three paths. Each operation retains
only its own outstanding request. Accept and receive transfer the result to
one caller. Release a losing handle on cancellation and on failed setup.

Use a closed option type, including address and port reuse, IPv6 only,
no delay, keepalive interval, reset on close, buffer size, time to live,
broadcast, multicast loopback and group membership. Use a direction for
buffer size queries and local or peer endpoint selection. Preserve unknown
or unavailable option errors. Only hand validated settings to the OS.
Connection and datagram owners track closure and check that the live
endpoint is the one that started an outstanding operation. Never hold a
guard across a wait, callback or close. A retired listener must not deliver
to a later listen on the same server.

Send and receive stream bytes through common:io.write and read with no
position. Interpret only a null write as a broken pipe. Retry a zero
write or null read after platform:io.ready with the same endpoint and
direction. No borrowed buffer crosses that wait. A short write advances the
offset once. Use platform:io.close for retirement. Use common:timers/wait.start
for delays. There is no socket-specific stream, delay, readiness, packet
accessor or close operation.

### 6.1. Calls reached by net, dgram and dns

* Request an IP interface index only for a named scope. Use
  common:threads.pooled for a system resolver call. One owned request
  holds host, port, family, datagram selector and hints. A reverse query
  takes one validated numeric Address and returns host and service. Both
  ordinary platform calls borrow their inputs only on that worker.
  Return the owned result to the requesting executor. Closing the wait
  retires a late delivery, including its owned values.
* Start a nonblocking stream connection exactly once. A true result is
  complete. On false, await io.ready(port, true) then finishConnect(port)
  once to check the actual connection error. Never infer success from
  writability. A cancelled attempt closes its endpoint and registration.
  Datagram association is synchronous. Clear the peer with null.
  A stream cannot use datagram disconnect.
* An IP listener opens a stream endpoint, selects address reuse, binds and
  starts listening before publication. Wait on read readiness after an
  empty accept. Compare the current handle after each suspension. Remove
  the old endpoint under the guard before closing it outside the guard.
  On shutdown discard a late accept. A datagram owner uses the same rule.
* Only common imports the selected platform. The public providers use
  common. No earlier forwarding module establishes demand. The platform
  owns the plain types of its contract and has no edge to common.

### 6.2. Ownership at the selected edge

Use the selected network types for Address, Packet and the closed option
alternatives. There is no method declaring a policy on a platform record.
Address contains family, text, port and scope, in that order. A received
packet supplies source and count. The caller lends its nonempty destination
only for the receive call, then consumes the returned prefix. The settings, wake and socket modules in common alone import
the corresponding platform operations. Use a single executor slot for
net settings. Use the alarm directly for a yield or a timeout.

A connection keeps a single active endpoint. Detach under its lock and
close after unlocking. Discarding a failed attempt must clear that specific
endpoint. Never close a replacement. The guarded take of the endpoint is
the only transfer to close or to pool storage. On a failed connection
attempt close the still-local endpoint or the one removed from the
channel, never a previously retired one. A detached endpoint stays with
the releasing call until the wake succeeds. On wake failure, close the
detached endpoint before propagating the failure. Report a second error
from that close through common:tasks.uncaught. Drop of the last channel
closes a remaining endpoint. A drop reports an error through uncaught
because it has no caller to receive one. Explicit close and abort still
propagate errors to the caller. Drain after a prior send shutdown leaves the send
side closed. Wake the next queued operation after releasing its guard. The idle pool keeps one owned entry
per detached endpoint and its key, ordered by return time. Checkout takes
the last matching entry, then checks pending data and errors without a
lock. Eviction removes the oldest entry first. Destruction drains all
remaining entries. The pool belongs to the program or its agent. Pool
selection and checkout do not need new native support.

In turns, a pending connection, lookup or read can lose its result to
cancellation, a failed wake or the failure of a task being closed. A
successful contender moves its value into a one-element list before
signalling in finally. A list holds only values that can be released
without an explicit finish. Check that requirement at the actual element
type. Preserve a successful null as an element. Transfer the list with
the task result. Take its only value after the waiting scope has released
its registrations and losing tasks. No result is copied. A failed task
still signals and delivers the original failure through its await.

Test both winning orders, cancellation before and during the wait,
a failed operation, nullable data and one release of a discarded result.

### 6.3. Contract records

The selected platform:network/types defines the following data. Each
constructor takes fields in this order. All fields are readonly. Use Copy for the small data
alternatives and Address. Packet has no borrowed or owned byte storage.

* Address(family int32, text string, port uint16, scope uint32)
* Packet(source Address, count uint32)
* Option is the closed union of Reuse(port boolean), IPv6Only(),
  ResetOnClose(), NoDelay(enabled boolean), KeepAlive(enabled boolean,
  milliseconds uint32), BufferSize(send boolean, bytes uint32),
  TimeToLive(multicast boolean, hops uint32), Broadcast(enabled boolean),
  MulticastLoopback(enabled boolean) and Membership(group Address,
  local Address or null, add boolean).

Endpoint is the opaque identity from platform:io. Preserve its identity on
a copy. Executing close retires the resource once. The endpoint never
denotes a subsequently opened socket. No conversion to a numeric fd.

## 7. Idle connections

Use common:network/pool.Pool(per, total, timeout, newest, evict). Limits
are uint32 counts, timeout is uint32 milliseconds and both selectors are
boolean. The manager owns the pool. Fetch uses a private executor slot
with limits 8 and 64, timeout 4000, newest first and eviction enabled.
The HTTP agent supplies its limits and order and declines excess returns.
A zero limit refuses storage. Zero timeout disables expiry.

Order entries by return time. Before admission and checkout, retire expired
entries by elapsed monotonic time. Checkout selects the newest or oldest
matching key as configured. Reject a connection with pending data or
failure and continue the search. Poll for read readiness with
platform:io.waitReady([port], [false], 0). Reuse only after a successful
empty poll. A failed poll cannot prove the socket idle. On return remove the oldest matching key
if its cap is full and eviction is enabled. If still full remove the oldest
overall. Reserve room for active connections by removing the oldest idle
entries until the sum fits. Avoid overflow in the sum.

Each detached entry owns its endpoint until taken. Its drop closes any
untaken endpoint. Report a close error through common:tasks.uncaught
after detaching the endpoint. Keep the mutable retirement list outside the guard.
Move removed entries into it under the guard and release the guard before
dropping the entries, including on clear and on early return. On checkout
clear the detached entry's socket only after restoring the connection.
One outstanding alarm per pool with expiring
entries uses an unreferenced timer and a weak owner. Wake at the first
deadline, round up to milliseconds and recompute after each wake. An
earlier alarm may wake after checkout or clear. It can expire only entries
whose own deadline passed. A timer failure retires the waiting entries
and propagates the error. No task retains the manager across a wait.

## 8. Resolver and wire format

The node:dns entry keeps its public names. Lookup uses §6.1. Keep result
order in a separate executor slot so lookup never needs to query DNS
settings. Resolve records via common:network/dns. One resolver owns the
server choice, source addresses, attempt timeout, round count and current
cancellation group. The program default has its own slot. Parse a complete
replacement list before changing state. Accept numeric addresses, IPv4
with a port and bracketed IPv6 with a port. Omitted and zero ports mean 53.
Only an unset list reads /etc/resolv.conf via the common file reader on
Linux and macOS. On macOS this file does not describe scoped resolvers.
Use the system lookup path to follow scoped system resolution. Parse nameserver fields in order, stripping comments
and separating fields on ASCII spaces and tabs. Preserve numeric scopes.
Ignore malformed directives. Propagate a failed read. There is no
implicit public fallback server. Each query takes a snapshot. Cancellation
swaps the group and wakes only its previous members outside the guard.
An empty explicit list cannot send a request.

Each round tries the configured servers in order. The default is four
rounds. An unset timeout or -1 selects 2000 milliseconds per attempt.
Reject smaller negative values and zero or out-of-range tries. Race the
whole attempt with a single timer, using the same race as connect. Keep
the winning result or failure, close the losing task and its registration.
In network/turns.deadline give the work to one background owner and
register the alarm with the timer owner. Both publish into one shared
result on the calling executor. The first publication wins, including
a failure. Wake outside the guard. Only a successful operation carries
one value. An empty success means expiry. A late result ends outside
the guard. On every exit detach the alarm and stop the work, even when
setup or delivery failed. A host promise without a close operation
still has its completion observed. It cannot replace the winner.
An outer cancellation closes the active attempt and fails with ECANCELLED.
Use the last transport or timeout error when rounds run out. Server
failure and refusal allow a later server. Name absence and a complete
negative response are terminal.

Encode one IN question with recursion desired and a fresh random 16-bit
transaction id. Use the common secure fill. Reverse lookup reverses IPv4
octets or IPv6 nibbles before requesting PTR. Count label and total wire
length in octets. Bind the configured source of the chosen family and
connect the datagram socket to the server. Match peer, id, response bit,
opcode, question name, type and class. Ignore unrelated packets. A
matching truncated reply retries the same question on TCP under the
same deadline. Each TCP message has a two-byte big-endian length. Read
exactly the frame and fail on premature EOF. Close both sockets on every
departure, including cancellation.

Bound every cursor read by the current field end. A pointer in a name
may refer only to earlier data in the message. Each jump lowers the
upper bound for the referenced name. Check labels and expanded size.
Compare label sequences, preserving the distinction between a dot
inside a label and a label separator. Parse records in message order.
Verify the count and length of all sections. Decode supported IN answers
directly into the shared DNS record union. Skip unknown types by length.
Respect alias chains and never return unrelated owners. A typed request
projects just its corresponding alternatives. No accessors by field
number or host resolver handles. Preserve TXT chunks, binary TLSA data,
integer TTL and record order. Keep the public node records for non-ANY
results and project the shared answer once at the public edge.


## 9. Errors and retirement

Project the original failure at the target boundary. Add the following
HostKind alternatives to the common report. The target preserves the
original code as well as the kind. Never parse message text. Limit the
policy to the operation that failed.

* TooManyOpenFiles (EMFILE), SystemFileLimit (ENFILE), NoBuffers
  (ENOBUFS) and OutOfMemory (ENOMEM) permit a short backoff before
  retrying an accept. A listener that has retired cannot retry.
* FamilyUnsupported (EAFNOSUPPORT) and AddressUnavailable (EADDRNOTAVAIL)
  permit the default wildcard bind to try IPv4 after IPv6 fails.
* ConnectionRefused (ECONNREFUSED) permits a datagram listener to
  report the operation error and continue receiving.

The executor runs a receive task in the background and the endpoint
controls its lifetime. Use no extra source watcher. A callback can
retire an endpoint and begin another listen. On failure after publication
remove only that particular listener. A previous attempt must leave a
later listener, phase and notifications alone.

## 10. Shared I/O results

All consumers of platform:io.read and write call common:io. The other
platform:io operations retain their existing contracts and users. Prefer
a direct progress result when the platform provides one. If the host
throws instead, classify WouldBlock (EAGAIN or EWOULDBLOCK) and
BrokenPipe (EPIPE) at the origin, retaining the actual code and cause.
Normalize WouldBlock on read to null, on write to zero, and BrokenPipe
on write to null. Never map a broken pipe on read to EOF. Rethrow every
other failure unchanged. Never retry a successful partial transfer.
When draining a socket, wait again after a null read or a positive count.
Only a present zero count ends the drain.

Socket accept and packet receive normalize WouldBlock to null and
packet send normalizes it to false. The rules live next to the stream
rules in common:io. No exception text is inspected. Readiness belongs
to the caller, including the decision to block, suspend or cancel.


## 11. Comparing sockets

Port carries the platform Endpoint and a uint64 number issued when an
open or accept first publishes that socket. The issuing executor owns
these network operations and the counter. Reserve zero. Fail on exhaustion
and close an unpublished endpoint. Preserve the number across checkout,
detach and restore. Compare only numbers from the same executor, including
after a listener callback, a blocked receive or a failed connection
attempt. Never compare a union of platform objects, raw descriptor numbers
or hashes. No operator or extra request is needed on a platform Endpoint.
