use std::path::Path;
use std::process::{Command, Stdio};

const DEFAULT_EDITOR: &str = if cfg!(windows) { "notepad" } else { "vi" };

fn resolve(editor: Option<&str>) -> &str {
    editor.map(str::trim).filter(|e| !e.is_empty()).unwrap_or(DEFAULT_EDITOR)
}

/// The editor command for `file`. A relative path starts with `./`, so a name such as `-R.md` can't read as an option.
pub fn command(editor: Option<&str>, file: &Path) -> Command {
    let editor = resolve(editor);
    let file = if file.is_relative() { Path::new(".").join(file) } else { file.to_path_buf() };
    #[cfg(unix)]
    {
        let mut c = Command::new("/bin/sh");
        c.arg("-c").arg(format!("{editor} \"$1\"")).arg("sh").arg(file);
        c
    }
    // Windows has no `sh`: the editor's words run as a program and its arguments, with the file last. The program
    // runs by its full path, so a `.cmd` shim such as VS Code's `code` is found.
    #[cfg(windows)]
    {
        let words = words(editor);
        let (prog, args) = words.split_first().map_or((DEFAULT_EDITOR, &[][..]), |(p, a)| (p.as_str(), a));
        let mut c = Command::new(crate::which::find(prog).map_or_else(|| prog.into(), std::path::PathBuf::into_os_string));
        c.args(args).arg(file);
        c
    }
}

/// The words of an editor line, split at spaces outside double quotes, with the quotes taken out, as a Windows
/// program reads its command line. Backslashes stay, so `"C:\Program Files\..."` is one word.
fn words(line: &str) -> Vec<String> {
    let (mut out, mut word, mut quoted, mut started) = (Vec::new(), String::new(), false, false);
    for c in line.chars() {
        match c {
            '"' => (quoted, started) = (!quoted, true),
            c if c.is_whitespace() && !quoted => {
                if started {
                    out.push(std::mem::take(&mut word));
                    started = false;
                }
            }
            c => {
                word.push(c);
                started = true;
            }
        }
    }
    if started {
        out.push(word);
    }
    out
}

/// The editor's name for a notice: the file name of its program.
fn name(line: &str) -> String {
    words(line).first().and_then(|p| Path::new(p).file_name()).map_or_else(|| line.to_string(), |n| n.to_string_lossy().into_owned())
}

pub fn run(file: &Path) -> Result<(), String> {
    let editor = std::env::var("EDITOR").ok();
    let line = resolve(editor.as_deref());
    let mut c = command(Some(line), file);
    let tty = |w: bool| std::fs::OpenOptions::new().read(!w).write(w).open(if w { crate::term::TTY_OUT } else { crate::term::TTY_IN }).map(Stdio::from).unwrap_or_else(|_| Stdio::inherit());
    c.stdin(tty(false)).stdout(tty(true)).stderr(tty(true));
    outcome(&name(line), c.status())
}

/// What a run of the editor `name` ended with. `sh` exits with 127 for a program it can't find, and on Windows,
/// where the editor runs with no shell, the start fails instead.
fn outcome(name: &str, status: std::io::Result<std::process::ExitStatus>) -> Result<(), String> {
    match status {
        Ok(s) if s.success() => Ok(()),
        Ok(s) if s.code() == Some(127) => Err(format!("Editor \"{name}\" not found. Set $EDITOR to your editor")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err(format!("Editor \"{name}\" not found. Set $EDITOR to your editor")),
        Ok(s) => Err(format!("Editor \"{name}\" failed ({s})")),
        Err(e) => Err(format!("Could not start the editor: {}", crate::error::io(&e))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    fn argv(c: &Command) -> (String, Vec<String>) {
        (c.get_program().to_string_lossy().into_owned(), c.get_args().map(|a| a.to_string_lossy().into_owned()).collect())
    }

    #[cfg(windows)]
    #[test]
    fn d5_editor_command() {
        let (prog, args) = argv(&command(Some(r#""C:\Program Files\Notepad++\notepad++.exe" -multiInst"#), Path::new(r"C:\a b.md")));
        assert_eq!((prog.as_str(), args), (r"C:\Program Files\Notepad++\notepad++.exe", vec!["-multiInst".to_string(), r"C:\a b.md".into()]), "a quoted path is one word");
        for blank in [Some("  "), None] {
            let (prog, args) = argv(&command(blank, Path::new("f.md")));
            assert!(prog.to_lowercase().ends_with("notepad.exe"), "{prog}");
            assert_eq!(args, [r".\f.md"]);
        }
        assert_eq!(argv(&command(None, Path::new("+!touch pwned.md"))).1, [r".\+!touch pwned.md"]);
        assert_eq!(argv(&command(None, Path::new("-R.md"))).1, [r".\-R.md"]);
    }

    #[cfg(windows)]
    #[test]
    fn a_cmd_editor_runs_by_its_full_path_with_the_file_as_one_argument() {
        let dir = std::env::temp_dir().join(format!("mddog-editor-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("ed.cmd"), "@echo off\r\necho %* 1>&2\r\n").unwrap();
        // Named without `.cmd`, as VS Code's `code` is: `Command` alone would look only for a `.exe`.
        let line = format!("\"{}\" --wait", dir.join("ed").display());
        let file = dir.join("a b&c.md");
        let out = command(Some(&line), &file).output().unwrap();
        assert!(out.status.success(), "{out:?}");
        assert_eq!(String::from_utf8_lossy(&out.stderr).trim_end(), format!("--wait \"{}\"", file.display()));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn an_editor_that_is_not_found_says_how_to_set_one() {
        let not_found = Err("Editor \"code\" not found. Set $EDITOR to your editor".to_string());
        assert_eq!(outcome("code", Err(std::io::ErrorKind::NotFound.into())), not_found, "Windows has no sh to exit with 127");
        assert_eq!(name(r#""C:\Program Files\Microsoft VS Code\bin\code.cmd" --wait"#), "code.cmd");
        assert_eq!(name("nvim -u NONE"), "nvim");
    }

    // The editor runs through `sh` only on Unix.
    #[cfg(unix)]
    #[test]
    fn d5_editor_command() {
        let c = command(Some("nvim -u NONE"), Path::new("/tmp/a b.md"));
        let args: Vec<_> = c.get_args().map(|a| a.to_string_lossy().into_owned()).collect();
        assert_eq!(c.get_program(), "/bin/sh");
        assert_eq!(args, vec!["-c", "nvim -u NONE \"$1\"", "sh", "/tmp/a b.md"]);
        let c = command(Some("  "), Path::new("f.md"));
        assert_eq!(c.get_args().nth(1).unwrap(), "vi \"$1\"");
        let c = command(None, Path::new("f.md"));
        assert_eq!(c.get_args().nth(1).unwrap(), "vi \"$1\"");
        let c = command(None, Path::new("+!touch pwned.md"));
        assert_eq!(c.get_args().nth(3).unwrap(), "./+!touch pwned.md");
        let c = command(None, Path::new("-R.md"));
        assert_eq!(c.get_args().nth(3).unwrap(), "./-R.md");
    }
}
