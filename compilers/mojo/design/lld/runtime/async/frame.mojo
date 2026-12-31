# HLD 05 §§5 and 6. A root may carry an owner wake without a package
# registration. Detach that borrowed address on every revoke before
# cancelling any source, even on takeover. Keep the close chain's
# prohibition on registered frames and reject a registered child.
# The owner of a retained task releases it even on a failed poll or end.
def _revoke[E: AnyType](at: Address, loop: E, cancel: Bool) raises Failure:
    """Clear the wake first. Take any registration, invalidate its root, then retire its rights once."""
    ...

# Suspended.drop knows its result type. Head.answered means a response
# is available, including a failed start for which the task has already
# closed. It does not prove occupancy. The generated drop checks
# Base.value.there(). The hand-written Call fixture must also distinguish
# an empty failure from a present value and reject a missing success.

# A step can take over a new branch whose leaf already received a
# delivery under its old registration. Descend again in the same poll.
# Return pending only at an unanswered leaf. Propagate each answer to
# its waiter once, taking the link before the waiter runs.
def pollframe[E: AnyType](root: Address, loop: E, step: StepFrame[E]) -> Bool:
    ...
