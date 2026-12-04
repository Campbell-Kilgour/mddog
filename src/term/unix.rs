//! The terminal on macOS and Linux: the controlling tty, termios raw mode, and the window size ioctl. `term` uses
//! this module or `windows` through the same functions, so the rest of mddog doesn't know which it runs on.
use std::fs::{File, OpenOptions};
use std::io;
use std::os::fd::{AsFd, AsRawFd};
use std::time::Duration;

use super::Size;

/// The files a child program, such as the editor, takes its keys from and writes to.
pub const TTY_IN: &str = "/dev/tty";
pub const TTY_OUT: &str = "/dev/tty";

/// Nothing to turn on: the tty reports its pixel size through `TIOCGWINSZ`, and a resize through `SIGWINCH`.
pub const SIZE_REPORTS_ON: &str = "";
pub const SIZE_REPORTS_OFF: &str = "";

/// The terminal settings `restore` puts back.
pub type Saved = libc::termios;

/// The tty as (input, output): two handles to the same open file.
pub fn open() -> io::Result<(File, File)> {
    let out = OpenOptions::new().read(true).write(true).open("/dev/tty")?;
    Ok((out.try_clone()?, out))
}

/// Puts the tty in raw mode and returns the settings it had.
pub fn raw(input: &File, _out: &File) -> io::Result<Saved> {
    let fd = input.as_raw_fd();
    // SAFETY: termios is plain integers, so all zeros is valid; fd is the open tty, and t outlives each call.
    unsafe {
        let mut t: libc::termios = std::mem::zeroed();
        if libc::tcgetattr(fd, &mut t) != 0 {
            return Err(io::Error::last_os_error());
        }
        let before = t;
        libc::cfmakeraw(&mut t);
        t.c_cc[libc::VMIN] = 1;
        t.c_cc[libc::VTIME] = 0;
        if libc::tcsetattr(fd, libc::TCSANOW, &t) != 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(before)
    }
}

pub fn restore(input: &File, _out: &File, saved: &Saved) {
    // SAFETY: input is the open tty, and saved is the termios tcgetattr filled in.
    unsafe { libc::tcsetattr(input.as_raw_fd(), libc::TCSANOW, saved) };
}

/// Drops input the viewer read no further, so it doesn't reach the shell.
pub fn discard_input(input: &File) {
    // SAFETY: input is the open tty.
    unsafe { libc::tcflush(input.as_raw_fd(), libc::TCIFLUSH) };
}

/// Unix reads the size from the tty, and never turns size reports on, so there is no report to keep.
pub const fn remember_size(_size: Size) {}

pub fn size_of(f: impl AsFd) -> Size {
    let mut ws = libc::winsize { ws_row: 0, ws_col: 0, ws_xpixel: 0, ws_ypixel: 0 };
    // SAFETY: TIOCGWINSZ writes one winsize through the pointer, and a bad fd only returns an error.
    unsafe { libc::ioctl(f.as_fd().as_raw_fd(), libc::TIOCGWINSZ, &mut ws) };
    Size { cols: ws.ws_col, rows: ws.ws_row, xpix: ws.ws_xpixel, ypix: ws.ws_ypixel }
}

pub fn readable(f: impl AsFd, timeout: Duration) -> bool {
    readable_fd(f.as_fd().as_raw_fd(), timeout)
}

fn readable_fd(fd: i32, timeout: Duration) -> bool {
    if fd < 0 || fd as usize >= libc::FD_SETSIZE {
        return true;
    }
    let micros = timeout.as_micros().min(i32::MAX as u128) as i64;
    let mut tv = libc::timeval { tv_sec: micros / 1_000_000, tv_usec: (micros % 1_000_000) as _ };
    // SAFETY: fd_set is plain integers, so all zeros is valid, and fd < FD_SETSIZE (checked above) keeps FD_SET in bounds.
    unsafe {
        let mut set: libc::fd_set = std::mem::zeroed();
        libc::FD_ZERO(&mut set);
        libc::FD_SET(fd, &mut set);
        libc::select(fd + 1, &mut set, std::ptr::null_mut(), std::ptr::null_mut(), &mut tv) > 0
    }
}

/// Reads what the tty has into `buf`. False at the end of input.
pub fn read(input: &mut File, buf: &mut Vec<u8>) -> io::Result<bool> {
    let mut chunk = [0u8; 4096];
    let n = io::Read::read(input, &mut chunk)?;
    buf.extend_from_slice(&chunk[..n]);
    Ok(n > 0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn readable_waits_for_input() {
        let (r, mut w) = io::pipe().unwrap();
        assert!(!readable(&r, Duration::from_millis(10)));
        w.write_all(b"x").unwrap();
        assert!(readable(&r, Duration::from_millis(10)));
        assert!(readable_fd(libc::FD_SETSIZE as i32 + 10, Duration::ZERO));
    }
}
