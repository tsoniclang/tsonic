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

## Preparation before spawn

Import prepare from `./native/native.rs` in src/native.ts. State the single
spawn and descriptor condition on the Tsonic wrapper in `src/native.ts`. Borrow Command mutably for this call only. Pass the
source as int32 and detached as boolean. Skip the call if the source
is absent and detached is false. Register one pre_exec hook capturing
only those two scalar values. After fork call setsid if requested,
then dup2 to descriptor 3 if a channel exists. Return the native error
immediately on either failure. No Tsonic callback runs after fork.

The caller owns the fresh close-on-exec File throughout the only spawn
of this Command. Keep the owner in the same scope as spawn. Pass -1
for no channel. An open source must be above 3 and reserved against
close or reuse. Keep this obligation on the private native call. There
is no general permission for callbacks or operations after fork.

Check session identity in a detached child and inherited channel
contents in a separate child. Test a combined launch. Keep the signal
module intact. Pin the revised crate to the 61 approved lines with
SHA-256 `6aafb971d51594462df9808158eae47df34665f64fd5a4376c75e63b23b550d5`.

## Launch and publication

Keep one plan shape parametrized by the channel type. Use Endpoint for
the native and service endpoint readers and int32 for the descriptor
reader. Move the lists when preparing the numbered request. Acquire
one lease on an optional endpoint and keep it through start. The
descriptor caller already holds that lease. The shared spawn code
duplicates the channel once and owns all pipes until spawn succeeds.

Construct the reaping owner immediately upon receiving the child id,
before acquiring the exit monitor. Pair that owner with the pid, exit
file and optional parent ends of the pipes. The native launch converts
those files to endpoints directly. A service Handle owns the reaper
and a mutex containing the unclaimed files. Store that entire Handle
under its release guard. Publishing this token must succeed before
any descriptor can escape. An abandoned Handle closes all remaining
files and runs the existing reaper. A loan for a signal or a status
read delegates to the same child as the native form.

Take all the files out of the mutex together. Reject a second take.
For service endpoints use the same endpoint conversion as the native
path. The fixed reply publishes all new tokens together. For descriptor
transfer check the exact fixed reply capacity and obtain the files
before extracting any numbers. The remaining operations only hand
over owned files and write fixed fields. No new lease, lookup or
allocation is needed after the first extraction. The two forms cannot
both claim the same launch.
