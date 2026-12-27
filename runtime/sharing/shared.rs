use crate::{Failure, Release, TryRelease};
use crate::count::{Atomic, Count, Plain};
use std::cell::UnsafeCell;
use std::mem::{ManuallyDrop, MaybeUninit};
use std::ptr::NonNull;

struct Block<T, C> {
    strong: C,
    weak: C,
    release: fn(T) -> Result<(), Failure>,
    value: UnsafeCell<MaybeUninit<T>>,
}

#[repr(transparent)]
pub struct Shared<T, C: Count>(NonNull<Block<T, C>>);
#[repr(transparent)]
pub struct Weak<T, C: Count>(NonNull<Block<T, C>>);

pub type Local<T> = Shared<T, Plain>;
pub type Concurrent<T> = Shared<T, Atomic>;
pub type LocalWeak<T> = Weak<T, Plain>;
pub type ConcurrentWeak<T> = Weak<T, Atomic>;

// Both handles can make a reader and either thread can be the last
// owner. Plain handles remain thread-local even for a Send + Sync payload.
unsafe impl<T: Send + Sync> Send for Concurrent<T> {}
unsafe impl<T: Send + Sync> Sync for Concurrent<T> {}
unsafe impl<T: Send + Sync> Send for ConcurrentWeak<T> {}
unsafe impl<T: Send + Sync> Sync for ConcurrentWeak<T> {}

fn allocate<T, C: Count>(value: T, release: fn(T) -> Result<(), Failure>) -> Shared<T, C> {
    let block = Box::new(Block {
        strong: C::one(),
        weak: C::one(),
        release,
        value: UnsafeCell::new(MaybeUninit::new(value)),
    });
    Shared(NonNull::from(Box::leak(block)))
}

pub fn new<T, C: Count>(value: T) -> Shared<T, C> { allocate(value, |_| Ok(())) }

pub fn new_releasing<T: Release, C: Count>(value: T) -> Shared<T, C> {
    allocate(value, |item| { item.release(); Ok(()) })
}

pub fn new_try<T: TryRelease, C: Count>(value: T) -> Shared<T, C> {
    allocate(value, TryRelease::try_release)
}

pub fn weaken<T, C: Count>(owner: &Shared<T, C>) -> Weak<T, C> {
    // An existing strong owner keeps the collective weak count alive.
    assert!(owner.block().weak.retain());
    Weak(owner.0)
}

pub fn upgrade<T, C: Count>(weak: &Weak<T, C>) -> Option<Shared<T, C>> {
    let block = weak.block();
    block.strong.retain().then(|| Shared(weak.0))
}

impl<T, C: Count> Clone for Shared<T, C> {
    #[inline(always)]
    fn clone(&self) -> Self {
        assert!(self.block().strong.retain());
        Self(self.0)
    }
}

impl<T, C: Count> Clone for Weak<T, C> {
    #[inline(always)]
    fn clone(&self) -> Self {
        assert!(self.block().weak.retain());
        Self(self.0)
    }
}

impl<T, C: Count> Weak<T, C> {
    fn block(&self) -> &Block<T, C> {
        // Even after the payload is gone, this weak count owns the header.
        unsafe { self.0.as_ref() }
    }
}

impl<T, C: Count> Shared<T, C> {
    fn block(&self) -> &Block<T, C> {
        // This strong handle holds the collective weak count on the block.
        unsafe { self.0.as_ref() }
    }

    pub fn payload(&self) -> *const T {
        // The strong count keeps the initialized value in place.
        self.block().value.get().cast()
    }

    #[inline(always)]
    fn finish(&mut self, planned: bool) -> Result<(), Failure> {
        let block = self.block();
        if !block.strong.last() { return Ok(()); }
        // Upgrade already fails. Hold the collective weak count through
        // cleanup, even if that cleanup consumes the final explicit Weak.
        let _hold = Weak(self.0);
        let value = unsafe { (*block.value.get()).assume_init_read() };
        if planned { (block.release)(value) } else { Ok(()) }
    }
}

impl<T, C: Count> Release for Shared<T, C> {
    #[inline(always)]
    fn release(self) { self.try_release().expect("infallible shared release"); }
}

impl<T, C: Count> TryRelease for Shared<T, C> {
    #[inline(always)]
    fn try_release(self) -> Result<(), Failure> { ManuallyDrop::new(self).finish(true) }
}

impl<T, C: Count> Drop for Shared<T, C> {
    fn drop(&mut self) { let _ = self.finish(false); }
}

impl<T, C: Count> Drop for Weak<T, C> {
    fn drop(&mut self) {
        if self.block().weak.last() {
            // Nothing can access the block again. The payload has been moved out.
            unsafe { drop(Box::from_raw(self.0.as_ptr())); }
        }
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
        unsafe { &*owner.payload() }.inside.replace(Some(weaken(&owner)));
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
                    let mut guard = crate::mutex::lock(unsafe { &*held.payload() }, "worker").unwrap();
                    unsafe { *guard.payload_mut() |= 1 << i; }
                    guard.release();
                    held.release();
                });
            }
        });
        let guard = crate::mutex::lock(unsafe { &*owner.payload() }, "joined").unwrap();
        assert_eq!(unsafe { *guard.payload() }, u8::MAX);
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
                assert_eq!(unsafe { *value.payload() }, 42);
                value.release();
            }
        });
        owner.release();
        other.join().unwrap();
        assert!(upgrade(&weak).is_none());
    }
}

unsafe impl<T: crate::Step, C: Count> crate::Step for Shared<T, C> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps) -> Result<(), Failure> {
        // The step owns the live handle until it transfers the weak count.
        let ptr = unsafe { (*at).0 };
        let block = unsafe { ptr.as_ref() };
        if block.strong.last() {
            // Transfer the collective weak count to the vacated handle
            // until the work queued for the payload has finished.
            let hold = at.cast::<Weak<T, C>>();
            unsafe {
                hold.write(Weak(ptr));
                steps.native(hold);
                steps.visit(block.value.get().cast::<T>());
            }
        }
        Ok(())
    }
}
