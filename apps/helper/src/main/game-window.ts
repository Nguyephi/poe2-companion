/**
 * Asks Windows which window is in the foreground (its title and process name only; no game memory
 * is touched). One PowerShell process stays running so each check is quick.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

export const isPoe2Window = (processName: string, title: string) =>
  title === "Path of Exile 2" && /^PathOfExile/i.test(processName);

const SCRIPT = `
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class Win {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
}
"@
while ($null -ne ($request = [Console]::In.ReadLine())) {
  $handle = [Win]::GetForegroundWindow()
  $title = New-Object System.Text.StringBuilder 256
  [void][Win]::GetWindowText($handle, $title, 256)
  $id = 0
  [void][Win]::GetWindowThreadProcessId($handle, [ref]$id)
  $name = (Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName
  [Console]::Out.WriteLine("$request\`t$name\`t$title")
}
`;

const TIMEOUT_MS = 1000;

export function watchGameWindow() {
  let child: ChildProcessWithoutNullStreams | null = null;
  let nextId = 0;
  const pending = new Map<string, (focused: boolean) => void>();

  function start() {
    const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
    const started = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
      { windowsHide: true },
    );
    const forget = () => {
      if (child === started) child = null;
    };
    started.on("error", forget);
    started.on("exit", forget);
    started.stdin.on("error", forget);
    createInterface({ input: started.stdout }).on("line", (line) => {
      const [id = "", processName = "", ...title] = line.split("\t");
      pending.get(id)?.(isPoe2Window(processName, title.join("\t")));
    });
    return started;
  }

  child = start();

  return {
    /** Resolves false if Windows does not answer in time. */
    isGameFocused(): Promise<boolean> {
      child ??= start();
      const id = String(++nextId);
      return new Promise((resolve) => {
        const done = (focused: boolean) => {
          clearTimeout(timer);
          pending.delete(id);
          resolve(focused);
        };
        const timer = setTimeout(() => done(false), TIMEOUT_MS);
        pending.set(id, done);
        child?.stdin.write(`${id}\n`);
      });
    },
    stop() {
      child?.kill();
      child = null;
    },
  };
}
