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

unsafe impl<T: crate::Step + 'static, C: Count> crate::Step for Shared<T, C> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps) -> Result<(), Failure> {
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
