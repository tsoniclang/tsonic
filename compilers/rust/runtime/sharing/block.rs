use std::mem::ManuallyDrop;
use std::ptr::NonNull;

/// A union arm with stable storage. Moving this handle does not retag
/// references to the payload. Only the final owner reconstructs the Box.
#[repr(transparent)]
pub struct Block<T>(NonNull<T>);

impl<T> Block<T> {
    pub fn new(value: T) -> Self {
        Self(NonNull::from(Box::leak(Box::new(value))))
    }

    pub fn payload(&self) -> *const T { self.0.as_ptr() }
    pub fn payload_mut(&mut self) -> *mut T { self.0.as_ptr() }

    pub fn into_inner(self) -> T {
        // Suppress Drop before recovering the unique allocation from new.
        let owner = ManuallyDrop::new(self);
        unsafe { *Box::from_raw(owner.0.as_ptr()) }
    }
}

impl<T> Drop for Block<T> {
    // Exactly one owner remains. Its pointer came from Box::leak.
    fn drop(&mut self) { unsafe { drop(Box::from_raw(self.0.as_ptr())) } }
}

// A move transfers the one owning handle. A shared reference can only
// expose shared access unless the caller separately proves exclusivity.
unsafe impl<T: Send> Send for Block<T> {}
unsafe impl<T: Sync> Sync for Block<T> {}

impl<T: Clone> Clone for Block<T> {
    // The shared handle keeps its initialized payload live during clone.
    fn clone(&self) -> Self { Self::new(unsafe { self.0.as_ref() }.clone()) }
}

impl<T: crate::Release> crate::Release for Block<T> {
    fn release(self) { self.into_inner().release() }
}

impl<T: crate::TryRelease> crate::TryRelease for Block<T> {
    fn try_release(self) -> Result<(), crate::Failure> { self.into_inner().try_release() }
}

#[test]
fn handle_moves_preserve_the_payload_address() {
    let mut block = Block::new(42);
    let at = block.payload_mut();
    let mut option = Some(block);
    unsafe { *at += 1 };
    assert_eq!(option.take().unwrap().into_inner(), 43);
    assert_eq!(size_of::<Option<Block<u8>>>(), size_of::<usize>());
}

unsafe impl<T: crate::Step<E>, E> crate::Step<E> for Block<T> {
    unsafe fn step(at: *mut Self, steps: &mut crate::Steps<E>) -> Result<(), crate::Failure> {
        // Drop the allocation as uninitialized storage after its payload.
        let payload = unsafe { (*at).0.as_ptr() };
        unsafe {
            steps.native(at.cast::<Block<std::mem::MaybeUninit<T>>>());
            steps.visit(payload);
        }
        Ok(())
    }
}
