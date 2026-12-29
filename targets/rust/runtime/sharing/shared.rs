use crate::{Failure, Release, TryRelease};
use crate::count::{Atomic, Count, Plain};

struct Block<T> {
    release: fn(T) -> Result<(), Failure>,
    value: T,
}

pub struct Shared<T, C: Count>(C::Strong<Block<T>>);
pub struct Weak<T, C: Count>(C::Weak<Block<T>>);

pub type Local<T> = Shared<T, Plain>;
pub type Concurrent<T> = Shared<T, Atomic>;
pub type LocalWeak<T> = Weak<T, Plain>;
pub type ConcurrentWeak<T> = Weak<T, Atomic>;

fn allocate<T, C: Count>(value: T, release: fn(T) -> Result<(), Failure>) -> Shared<T, C> {
    Shared(C::new(Block { value, release }))
}

pub fn new<T, C: Count>(value: T) -> Shared<T, C> { allocate(value, |_| Ok(())) }

pub fn new_releasing<T: Release, C: Count>(value: T) -> Shared<T, C> {
    allocate(value, |item| { item.release(); Ok(()) })
}

pub fn new_try<T: TryRelease, C: Count>(value: T) -> Shared<T, C> {
    allocate(value, TryRelease::try_release)
}

pub fn weaken<T, C: Count>(owner: &Shared<T, C>) -> Weak<T, C> {
    Weak(C::downgrade::<Block<T>>(&owner.0))
}

pub fn upgrade<T, C: Count>(weak: &Weak<T, C>) -> Option<Shared<T, C>> {
    C::upgrade::<Block<T>>(&weak.0).map(Shared)
}

impl<T, C: Count> Clone for Shared<T, C> {
    fn clone(&self) -> Self { Self(self.0.clone()) }
}

impl<T, C: Count> Clone for Weak<T, C> {
    fn clone(&self) -> Self { Self(self.0.clone()) }
}

impl<T, C: Count> Shared<T, C> {
    pub fn payload(&self) -> &T { &self.0.value }
}

impl<T, C: Count> Release for Shared<T, C> {
    fn release(self) { self.try_release().expect("infallible shared release"); }
}

impl<T, C: Count> TryRelease for Shared<T, C> {
    fn try_release(self) -> Result<(), Failure> {
        let Some(block) = C::into_inner::<Block<T>>(self.0) else { return Ok(()) };
        (block.release)(block.value)
    }
}

// The weak key is specific to the closed state type. One list owns the
// strong claims for all keys, including keys initialized by other factories.
pub struct ThreadSlot<T, C: Count> {
    active: std::cell::Cell<bool>,
    current: std::cell::RefCell<Option<Weak<T, C>>>,
}

pub type LocalSlot<T> = ThreadSlot<T, Plain>;
pub type ConcurrentSlot<T> = ThreadSlot<T, Atomic>;

pub const fn thread_key<T, C: Count>() -> ThreadSlot<T, C> {
    ThreadSlot { active: std::cell::Cell::new(false), current: std::cell::RefCell::new(None) }
}

struct Owners(Vec<Box<dyn FnOnce()>>);

impl Drop for Owners {
    fn drop(&mut self) {
        while let Some(end) = self.0.pop() { end(); }
    }
}

std::thread_local! {
    static OWNERS: std::cell::RefCell<Owners> = const { std::cell::RefCell::new(Owners(Vec::new())) };
}

pub fn thread_slot<T: 'static, C: Count + 'static>(
    key: &'static std::thread::LocalKey<ThreadSlot<T, C>>,
    make: impl FnOnce() -> Result<Shared<T, C>, Failure>,
    site: &'static str,
) -> Result<Shared<T, C>, Failure> {
    let closed = |_| Failure::new("Thread slots are closing".into(), site);
    OWNERS.try_with(|owners| {
        key.try_with(|slot| {
            if let Some(owner) = slot.current.borrow().as_ref().and_then(upgrade) {
                return Ok(owner);
            }
            if slot.active.replace(true) {
                return Err(Failure::new("Recursive thread slot initialization".into(), site));
            }
            let attempt = make();
            slot.active.set(false);
            let owner = attempt?;
            let strong = owner.clone();
            owners.borrow_mut().0.push(Box::new(move || strong.release()));
            slot.current.replace(Some(weaken(&owner)));
            Ok(owner)
        }).map_err(closed)?
    }).map_err(closed)?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};

    struct Probe<'a> {
        observed: &'a Cell<bool>,
        inside: RefCell<Option<LocalWeak<Probe<'a>>>>,
    }

    impl Release for Probe<'_> {
        fn release(self) {
            let weak = self.inside.into_inner().unwrap();
            self.observed.set(upgrade(&weak).is_none());
        }
    }

    #[test]
    fn zero_precedes_hook_and_payload_may_hold_the_last_weak() {
        let observed = Cell::new(false);
        let owner: Local<_> = new_releasing(Probe { observed: &observed, inside: RefCell::new(None) });
        owner.payload().inside.replace(Some(weaken(&owner)));
        owner.clone().release();
        assert!(!observed.get());
        owner.release();
        assert!(observed.get());
    }

    #[test]
    fn eight_workers_upgrade_and_update_one_locked_payload() {
        let owner: Concurrent<_> = new(crate::mutex::new(0u8));
        let weak = weaken(&owner);
        let ready = &std::sync::Barrier::new(8);
        std::thread::scope(|scope| {
            for i in 0..8 {
                let worker = weak.clone();
                scope.spawn(move || {
                    let held = upgrade(&worker).unwrap();
                    ready.wait();
                    // The upgraded claim keeps the mutex alive through unlock.
                    let mut guard = crate::mutex::lock(held.payload(), "worker").unwrap();
                    *guard.payload_mut() |= 1 << i;
                    guard.release();
                    held.release();
                });
            }
        });
        let guard = crate::mutex::lock(owner.payload(), "joined").unwrap();
        assert_eq!(*guard.payload(), u8::MAX);
        guard.release();
        owner.release();
        assert!(upgrade(&weak).is_none());
    }

    #[test]
    fn upgrade_races_with_last_release() {
        let owner: Concurrent<_> = new(42);
        let weak = weaken(&owner);
        let worker = weak.clone();
        let other = std::thread::spawn(move || {
            if let Some(value) = upgrade(&worker) {
                assert_eq!(*value.payload(), 42);
                value.release();
            }
        });
        owner.release();
        other.join().unwrap();
        assert!(upgrade(&weak).is_none());
    }
}

unsafe impl<T: crate::Step<E> + 'static, C: Count, E> crate::Step<E> for Shared<T, C> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps<E>) -> Result<(), Failure> {
        // The existing step transfers a live handle once. The queue owns
        // the extracted payload independently of the released allocation.
        unsafe {
            let owner = at.read();
            if let Some(block) = C::into_inner::<Block<T>>(owner.0) {
                steps.boxed(Box::new(block.value));
            }
        }
        Ok(())
    }
}

impl<T: crate::ReleaseWith<E>, C: Count, E> crate::ReleaseWith<E> for Shared<T, C> {
    fn release_with(self, executor: &E) {
        if let Some(block) = C::into_inner::<Block<T>>(self.0) { block.value.release_with(executor); }
    }
}

impl<T: crate::TryReleaseWith<E>, C: Count, E> crate::TryReleaseWith<E> for Shared<T, C> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        let Some(block) = C::into_inner::<Block<T>>(self.0) else { return Ok(()) };
        block.value.try_release_with(executor)
    }
}
