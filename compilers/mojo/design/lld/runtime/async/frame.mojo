# HLD 05 §§5 and 6. A root may carry an owner wake without a package
# registration. Detach that borrowed address on every revoke before
# cancelling any source, even on takeover. Keep the close chain's
# prohibition on registered frames and reject a registered child.
# The owner of a retained task releases it even on a failed poll or end.
def _revoke[E: AnyType](at: Address, loop: E, cancel: Bool) raises Failure:
    """Clear the wake first. Take any registration, invalidate its root, then retire its rights once."""
    ...
