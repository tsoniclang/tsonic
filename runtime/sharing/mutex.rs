use crate::{Failure, Release, fault};
use std::sync::{Mutex as Lock, MutexGuard};
use std::sync::atomic::{AtomicUsize, Ordering::{Acquire, Relaxed, Release as Publish}};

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
    value: Lock<T>,
}

pub struct Guard<'a, T> {
    owner: &'a AtomicUsize,
    value: MutexGuard<'a, T>,
}

pub fn new<T>(value: T) -> Mutex<T> {
    Mutex { owner: AtomicUsize::new(0), value: Lock::new(value) }
}

pub fn lock<'a, T>(mutex: &'a Mutex<T>, site: &'static str) -> Result<Guard<'a, T>, Failure> {
    let thread = THREAD.with(|id| *id);
    if mutex.owner.load(Acquire) == thread { return Err(fault::reentry(site)); }
    let value = mutex.value.lock().unwrap_or_else(|poison| poison.into_inner());
    mutex.owner.store(thread, Publish);
    Ok(Guard { owner: &mutex.owner, value })
}

impl<T> Guard<'_, T> {
    pub fn payload(&self) -> *const T { &*self.value }
    pub fn payload_mut(&mut self) -> *mut T { &mut *self.value }
}

impl<T> Drop for Guard<'_, T> {
    fn drop(&mut self) {
        // Clear before MutexGuard unlocks, so the next owner cannot be erased.
        self.owner.store(0, Publish);
    }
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
    unsafe { *first.payload_mut() += 1; }
    first.release();
    let second = lock(&mutex, "second").unwrap();
    assert_eq!(unsafe { *second.payload() }, 2);
}

impl<T: crate::TryRelease> crate::TryRelease for Mutex<T> {
    fn try_release(self) -> Result<(), Failure> {
        self.value.into_inner().unwrap_or_else(|poison| poison.into_inner()).try_release()
    }
}

unsafe impl<T: crate::Step> crate::Step for Mutex<T> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps) -> Result<(), Failure> {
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
