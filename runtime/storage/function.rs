use crate::{Failure, Release, TryRelease};

// Only the generated adapter can establish the correspondence between the
// erased pointer, the typed function entry and the storage-specific release.
pub struct Code<F: 'static> {
    pub call: F,
    pub release: unsafe fn(*mut ()) -> Result<(), Failure>,
}

pub struct Function<F: 'static> {
    environment: *mut (),
    code: &'static Code<F>,
}

impl<F: 'static> Function<F> {
    pub fn environment(&self) -> *mut () { self.environment }
    pub fn call(&self) -> &F { &self.code.call }

    /// # Safety
    /// Both entries must accept a null environment.
    pub const unsafe fn plain(code: &'static Code<F>) -> Self {
        Self { environment: std::ptr::null_mut(), code }
    }

    /// # Safety
    /// The table must call through T and release with end::<T>. The address
    /// must be exclusive, uninitialized and stable through that release.
    pub unsafe fn local<T>(at: *mut T, value: T, code: &'static Code<F>) -> Self {
        unsafe { at.write(value); }
        Self { environment: at.cast(), code }
    }

    /// # Safety
    /// The table must call through T and release with free::<T>.
    pub unsafe fn owned<T>(value: T, code: &'static Code<F>) -> Self {
        Self { environment: Box::into_raw(Box::new(value)).cast(), code }
    }
}

impl<F> Release for Function<F> {
    fn release(self) { self.try_release().expect("infallible environment release"); }
}

impl<F> TryRelease for Function<F> {
    fn try_release(self) -> Result<(), Failure> { unsafe { (self.code.release)(self.environment) } }
}

pub fn nothing(_: *mut ()) -> Result<(), Failure> { Ok(()) }

/// # Safety
/// The caller owns the initialized T in a live frame and ends it once.
pub unsafe fn end<T: TryRelease>(at: *mut ()) -> Result<(), Failure> {
    let value = unsafe { at.cast::<T>().read() };
    value.try_release()
}

/// # Safety
/// The caller owns the initialized allocation returned by owned::<T>.
pub unsafe fn free<T: TryRelease>(at: *mut ()) -> Result<(), Failure> {
    let value = unsafe { Box::from_raw(at.cast::<T>()) };
    (*value).try_release()
}

#[cfg(test)]
mod tests {
    use super::*;

    type Unary = Function<unsafe fn(*mut (), i32) -> Result<i32, crate::Failure>>;
    fn next(value: i32) -> i32 { value.wrapping_add(1) }

    #[test]
    fn declared_entry_and_arrow_share_one_signature() {
        let f = unsafe { Unary::plain(&Code { call: |_, x| Ok(next(x)), release: nothing }) };
        let g = unsafe { Unary::plain(&Code { call: |_, x| Ok(-x), release: nothing }) };
        for (function, expected) in [(f, 4), (g, -3)] {
            let result = unsafe { (function.call())(function.environment(), 3) };
            assert_eq!(result.unwrap(), expected);
            function.release();
        }
        assert_eq!(size_of::<Option<Unary>>(), size_of::<usize>() * 2);
    }

    struct Captures(*mut i32);
    impl TryRelease for Captures {
        fn try_release(self) -> Result<(), Failure> { unsafe { *self.0 += 1; } Ok(()) }
    }

    fn add(at: *mut Captures, n: i32) -> i32 {
        unsafe { *(*at).0 += n; *(*at).0 }
    }

    #[test]
    fn release_a_borrowed_capture_in_either_storage() {
        let mut sum = 0;
        let mut space = crate::Space::<Captures>::new();
        unsafe {
            let f = Unary::local(space.at(), Captures(&raw mut sum), &Code {
                call: |env, x| Ok(add(env.cast(), x)), release: end::<Captures>,
            });
            assert_eq!((f.call())(f.environment(), 3).unwrap(), 3);
            f.release();
            let g = Unary::owned(Captures(&raw mut sum), &Code {
                call: |env, x| Ok(add(env.cast(), x)), release: free::<Captures>,
            });
            assert_eq!((g.call())(g.environment(), 2).unwrap(), 6);
            g.release();
        }
        assert_eq!(sum, 7);
    }
}
