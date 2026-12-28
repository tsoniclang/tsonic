# Watch registration and inherited channel

## Registration

Keep tree traversal, registration and polling in fs/watch. The service
state owns one complete Watch. The readiness object and this state have
different lifetimes. In bridge/watch open the watch once and return its
state with a copy of the same Endpoint. In the descriptor form acquire
one lease and use File.try_clone to make a fresh close-on-exec file
watching the same queue. Return the number only after construction of
the state. No other operation takes ownership of the watch descriptor.

Both forms poll through fs/watch with a read loan on the state. Closing
the readiness endpoint interrupts the consumer wait. Any remaining
active poll keeps the registration alive. Removing the table entry waits
for those loans and drops the original tree and endpoint. The retirement
root needs no second close. The descriptor consumer closes its own copy.

## Parent adoption

Keep the parent, peer, address family, stream and inheritance checks
together in system/context. Return the accepted number after setting
close-on-exec. Until then a mismatch leaves the descriptor alone.
The ordinary provider builds the Endpoint with the existing File
adoption. The descriptor bridge returns the accepted number directly.
Neither path duplicates it or changes ownership on a mismatch.
