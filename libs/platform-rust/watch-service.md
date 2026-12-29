# Watch registration and inherited channel

## Registration

Keep tree traversal, registration and polling in fs/watch. The service
state owns one complete Watch. The readiness object and this state have
different lifetimes. In bridge/watch open the watch once and return its
state directly. This keeps the writer's complete release guard intact.
Lend the state to watchPort to obtain a copy of the same Endpoint.
In the descriptor form acquire
one lease and use File.try_clone to make a fresh close-on-exec file
watching the same queue. Return the number only after construction of
the state. No other operation takes ownership of the watch descriptor.

Both forms poll through fs/watch with a read loan on the state. Closing
the readiness endpoint interrupts the consumer wait. Any remaining
active poll keeps the registration alive. Removing the table entry waits
for those loans and transfers ownership into the retirement root. Its
scope ends the tree and endpoint. The descriptor consumer closes its own copy.

## Parent adoption

Keep the parent, peer, address family, stream and inheritance checks
together in system/context. Return the accepted number after setting
close-on-exec. Until then a mismatch leaves the descriptor alone.
The ordinary provider builds the Endpoint with the existing File
adoption. The descriptor bridge returns the accepted number directly.
Neither path duplicates it or changes ownership on a mismatch.

Read each vars_os pair through its two named fields first and second.
Keep both strings alive until their UTF-8 views are joined. The
directory and environment readers return owned text.

## Machine requests

Share the three empty request classes and MachineQuery from a single
source in system/queries. Keep the system calls and result alternatives
in os. In bridge/queries provide one function for each request, returning
the same named MachineReply union. The installed os module dispatches
by the public request class and re-exports the other eight operations.
There is no integer request code or second copy of the result shapes.
