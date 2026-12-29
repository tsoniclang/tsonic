#![forbid(unsafe_code)]

/// Recursive alternatives own their payload. Reborrow only at the
/// selection site and transfer the value when consuming the arm.
#[derive(Clone)]
#[repr(transparent)]
pub struct Block<T>(Box<T>);

impl<T> Block<T> {
    pub fn new(value: T) -> Self { Self(Box::new(value)) }
    pub fn into_inner(self) -> T { *self.0 }
}

impl<T> std::ops::Deref for Block<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.0 }
}

impl<T> std::ops::DerefMut for Block<T> {
    fn deref_mut(&mut self) -> &mut T { &mut self.0 }
}

impl<T: crate::Release> crate::Release for Block<T> {
    fn release(self) { self.into_inner().release() }
}

impl<T: crate::TryRelease> crate::TryRelease for Block<T> {
    fn try_release(self) -> Result<(), crate::Failure> { self.into_inner().try_release() }
}

#[test]
fn handle_moves_preserve_the_payload_address() {
    let block = Block::new(42);
    let address = std::ptr::from_ref(&*block);
    let mut option = Some(block);
    let value = option.as_mut().unwrap();
    assert_eq!(address, std::ptr::from_ref(&**value));
    **value += 1;
    assert_eq!(option.take().unwrap().into_inner(), 43);
    assert_eq!(size_of::<Option<Block<u8>>>(), size_of::<usize>());
}
