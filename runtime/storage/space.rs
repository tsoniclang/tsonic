use std::mem::MaybeUninit;

// The release plan owns destruction. Rust never drops a partially initialized slot.
#[repr(transparent)]
pub struct Space<T>(MaybeUninit<T>);

impl<T> Space<T> {
    pub const fn new() -> Self { Self(MaybeUninit::uninit()) }

    pub fn at(&mut self) -> *mut T { self.0.as_mut_ptr() }

    pub fn fill(&mut self, value: T) { self.0.write(value); }

    /// # Safety
    /// The slot must be completely initialized and becomes empty after the move.
    pub unsafe fn take(&mut self) -> T { unsafe { self.0.assume_init_read() } }
}

impl<T> Default for Space<T> {
    fn default() -> Self { Self::new() }
}
