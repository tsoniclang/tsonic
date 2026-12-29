use crate::{Failure, Release, fault};
use std::marker::PhantomData;
use std::sync::{Condvar, Mutex as Lock, MutexGuard};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering::{Acquire, Relaxed, Release as Publish}};

static NEXT: AtomicUsize = AtomicUsize::new(1);
thread_local! {
    static THREAD: usize = {
        let number = NEXT.fetch_add(1, Relaxed);
        if number == 0 { std::process::abort(); }
        number
    };
}

pub struct Mutex<T> {
    owner: AtomicUsize,
    identity: AtomicU64,
    value: Lock<T>,
}

pub struct Guard<'a, T> {
    mutex: &'a Mutex<T>,
    value: Option<MutexGuard<'a, T>>,
}

pub fn new<T>(value: T) -> Mutex<T> {
    Mutex { owner: AtomicUsize::new(0), identity: AtomicU64::new(0), value: Lock::new(value) }
}

pub fn lock<'a, T>(mutex: &'a Mutex<T>, site: &'static str) -> Result<Guard<'a, T>, Failure> {
    let thread = THREAD.with(|id| *id);
    if mutex.owner.load(Acquire) == thread { return Err(fault::reentry(site)); }
    let value = mutex.value.lock().unwrap_or_else(|poison| poison.into_inner());
    mutex.owner.store(thread, Publish);
    Ok(Guard { mutex, value: Some(value) })
}

impl<T> Guard<'_, T> {
    pub fn payload(&self) -> &T { self.value.as_deref().expect("locked guard") }
    pub fn payload_mut(&mut self) -> &mut T { self.value.as_deref_mut().expect("locked guard") }
}

impl<T> Drop for Guard<'_, T> {
    fn drop(&mut self) {
        // Clear before MutexGuard unlocks, so the next owner cannot be erased.
        if self.value.is_some() { self.mutex.owner.store(0, Publish); }
    }
}

// The number binds a wait set to a movable lock without retaining its payload.
// Only the lock, never the identity counter, synchronizes payload access.
fn identity(slot: &AtomicU64) -> Result<u64, Failure> {
    static LAST: AtomicU64 = AtomicU64::new(0);
    let mut last = LAST.load(Relaxed);
    loop {
        let bound = slot.load(Relaxed);
        if bound != 0 { return Ok(bound); }
        let Some(next) = last.checked_add(1) else {
            return Err(Failure::new(crate::Text::literal("Mutex identities exhausted"), "condition"));
        };
        match LAST.compare_exchange_weak(last, next, Relaxed, Relaxed) {
            Ok(_) => return Ok(match slot.compare_exchange(0, next, Relaxed, Relaxed) {
                Ok(_) => next,
                Err(winner) => winner,
            }),
            Err(current) => last = current,
        }
    }
}

pub struct Condition<T> {
    identity: u64,
    waiters: Condvar,
    marker: PhantomData<fn(T) -> T>,
}

pub fn condition<T>(mutex: &Mutex<T>) -> Result<Condition<T>, Failure> {
    Ok(Condition { identity: identity(&mutex.identity)?, waiters: Condvar::new(), marker: PhantomData })
}

impl<T> Condition<T> {
    pub fn wait(&self, guard: &mut Guard<'_, T>) -> Result<(), Failure> {
        if self.identity != guard.mutex.identity.load(Relaxed) {
            return Err(Failure::new(crate::Text::literal("The guard belongs to another mutex"), "Condition.wait"));
        }
        let locked = guard.value.take().expect("locked guard");
        let owner = guard.mutex.owner.swap(0, Publish);
        let locked = self.waiters.wait(locked).unwrap_or_else(|poison| poison.into_inner());
        guard.value = Some(locked);
        guard.mutex.owner.store(owner, Publish);
        Ok(())
    }

    pub fn signal(&self) { self.waiters.notify_one(); }

    #[allow(non_snake_case)] // Public member spelling of the library contract.
    pub fn signalAll(&self) { self.waiters.notify_all(); }
}

impl<T> Release for Guard<'_, T> {
    fn release(self) { drop(self); }
}

impl<T: Release> Release for Mutex<T> {
    fn release(self) { self.value.into_inner().unwrap_or_else(|poison| poison.into_inner()).release(); }
}

#[test]
fn reentry_fails_without_deadlock_and_release_unlocks() {
    let mutex = new(1);
    let mut first = lock(&mutex, "first").unwrap();
    assert!(lock(&mutex, "again").is_err());
    *first.payload_mut() += 1;
    first.release();
    let second = lock(&mutex, "second").unwrap();
    assert_eq!(*second.payload(), 2);
}

impl<T: crate::TryRelease> crate::TryRelease for Mutex<T> {
    fn try_release(self) -> Result<(), Failure> {
        self.value.into_inner().unwrap_or_else(|poison| poison.into_inner()).try_release()
    }
}

unsafe impl<T: crate::Step<E>, E> crate::Step<E> for Mutex<T> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps<E>) -> Result<(), Failure> {
        let lock = unsafe { at.read() };
        let value = lock.value.into_inner().unwrap_or_else(|poison| poison.into_inner());
        // The old lock is gone. The original storage fits its payload
        // and remains live for the entire release of this child.
        unsafe {
            at.cast::<T>().write(value);
            steps.visit(at.cast::<T>());
        }
        Ok(())
    }
}

impl<T: crate::ReleaseWith<E>, E> crate::ReleaseWith<E> for Mutex<T> {
    fn release_with(self, executor: &E) {
        self.value.into_inner().unwrap_or_else(|poison| poison.into_inner()).release_with(executor);
    }
}

impl<T: crate::TryReleaseWith<E>, E> crate::TryReleaseWith<E> for Mutex<T> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        self.value.into_inner().unwrap_or_else(|poison| poison.into_inner()).try_release_with(executor)
    }
}
