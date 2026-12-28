# Child process transfers

## Channel duplication

Both paths supply a borrowed number under a live lease. The endpoint
path holds the platform lease and the descriptor path holds the caller's
lease for the whole service call. Use one helper aboveChannel in
descriptor/duplicate.ts. Call fcntl with F_DUPFD_CLOEXEC and lower
bound 4. On failure take the operating system error immediately. On
success turn only the new descriptor into File with File.from_raw_fd
before any other work. No operation adopts the source.

The source can itself be 3. A fresh number above 3 prevents dup2 in
pre_exec from becoming a no-op with close-on-exec still set. Hold
the fresh File until spawn completes or fails. Check source 3, an
occupied 4, a bad descriptor, exhaustion and visibility after exec.
Check the borrowed source still works after the duplicate closes.
