// Starts `python3 -E -s companion.py [run args]` as a child, passes SIGTERM and SIGINT on to it, waits, and
// exits with its status. Full Disk Access is granted to this launcher; macOS gives its children (python,
// and the jobs it starts) the same access, so it need not be granted to every Python script. Because that
// access is wide, the launcher runs nothing else: the program must be a Python, the script must be the
// companion.py beside this launcher, and the child gets only a short list of environment variables.
//
//     MorrowCompanion /path/to/python3 /path/to/companion.py [run args]
import Foundation

func usage() -> Never {
  FileHandle.standardError.write(
    Data("usage: MorrowCompanion <python> <companion.py> [run args]\n".utf8))
  exit(2)
}

let arguments = Array(CommandLine.arguments.dropFirst())
guard arguments.count >= 2 else { usage() }
let program = URL(fileURLWithPath: arguments[0])
let script = URL(fileURLWithPath: arguments[1]).resolvingSymlinksInPath()

// The program is a Python (python, python3, python3.12), found by its own name.
let name = program.lastPathComponent
guard name.range(of: #"^python(3(\.[0-9]+)?)?$"#, options: .regularExpression) != nil else {
  usage()
}

// The script is the companion.py in the folder above this launcher's bin/.
guard let me = Bundle.main.executableURL?.resolvingSymlinksInPath() else { usage() }
let companion = me.deletingLastPathComponent().deletingLastPathComponent()
  .appendingPathComponent("companion.py").resolvingSymlinksInPath()
guard script.path == companion.path else { usage() }

// Only what the companion needs from the environment: no PYTHONPATH, DYLD_*, tokens or keys.
let keep: Set<String> = ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG"]
let environment = ProcessInfo.processInfo.environment.filter { key, _ in
  keep.contains(key) || key.hasPrefix("LC_") || key.hasPrefix("MORROW_")
}

let child = Process()
child.executableURL = program
child.arguments = ["-E", "-s", companion.path] + Array(arguments.dropFirst(2))
child.environment = environment
child.terminationHandler = { finished in
  // A child ended by a signal is reported the way a shell does: 128 plus the signal.
  exit(
    finished.terminationReason == .uncaughtSignal
      ? 128 + finished.terminationStatus : finished.terminationStatus)
}

var sources: [DispatchSourceSignal] = []
for number in [SIGTERM, SIGINT] {
  signal(number, SIG_IGN)
  let source = DispatchSource.makeSignalSource(signal: number, queue: .main)
  source.setEventHandler {
    if child.isRunning { kill(child.processIdentifier, number) }
  }
  source.resume()
  sources.append(source)
}

do {
  try child.run()
} catch {
  FileHandle.standardError.write(
    Data("can't start \(program.path): \(error.localizedDescription)\n".utf8))
  exit(127)
}
dispatchMain()
