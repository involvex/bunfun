export async function showHelp() {
  console.log("Bunfun CLI Help");
  console.log("");
  console.log(`
Usage: bunfun <command> [options]

Commands:
  init            Create a new Bun project
  version         Show bunfun version
  convert         Convert an existing project to Bun
  doctor          Diagnose project for Bun compatibility
  tui             Launch TUI playground (experimental)
  serve <dir>     Serve a static Folder

Doctor Command Options:
  --process <command>    Analyze a running process or start one for analysis
  --file <path>          Analyze specific file (package.json, tsconfig.json, etc.)
  --output <path>        Save analysis report to file (JSON format)
  --format <json|text>   Output format (default: text for console, json for file)
  --watch                Monitor process in real-time (for process analysis)

Serve Command Options:
  --port <number>        Port to serve on (default: 3030)
  --dir <path>           Directory to serve (default: current directory)
  --host <host>          Host to bind to (default: localhost)
  --help                 Show this help message
  --list -l              Enable directory files listing

Examples:
  bunfun init                           # Create new project
  bunfun version                        # Show bunfun version
  bunfun convert                        # Convert existing project
  bunfun doctor                         # Check project health
  bunfun doctor --process "bun run dev" # Analyze running process
  bunfun doctor --file package.json     # Analyze specific file
  bunfun doctor --output report.json    # Save analysis to file
  bunfun doctor --watch                 # Monitor process in real-time
  bunfun tui                            # Launch TUI interface
  bunfun serve                          # Serve current directory
  bunfun serve --port 3000              # Serve on port 3000
  bunfun serve --dir C:\\my-project      # Serve directory my-project
  bunfun serve -h 0.0.0.0 public -l     # Serve 'public' directory on all interfaces with listing

For more information, visit: https://github.com/involvex/bunfun
      `);
}
