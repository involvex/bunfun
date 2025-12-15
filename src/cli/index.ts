export async function run() {
  const args = process.argv.slice(2);
  const command = args[0];

  console.log("🎉 bunfun - Interactive Bun project creator & converter v0.1.0");
  console.log("=".repeat(50));

  // Show help if no command provided or if help explicitly requested
  if (!command || command === "--help" || command === "-h") {
    showHelp();
    return;
  }

  switch (command) {
    case "init":
      {
        const { runInit } = await import("./commands/init");
        await runInit();
      }
      break;
    case "help": {
      const { showHelp } = await import("./commands/help");
      showHelp();
      break;
    }

    case "convert":
      {
        const { runConvert } = await import("./commands/convert");
        await runConvert();
      }
      break;

    case "doctor":
      {
        const { runDoctor } = await import("./commands/doctor");
        await runDoctor();
      }
      break;

    case "version":
    case "--version":
    case "-v": {
      const { showversion } = await import("./commands/version");
      showversion();
      return; // Exit after showing version
    }
    // break;

    case "tui":
      {
        const { runTui } = await import("./commands/tui");
        await runTui();
      }
      break;

    default:
      console.log(`❌ Unknown command: ${command}`);
      console.log("Use 'bunfun --help' for usage information.");
      process.exit(1);
  }
}

function showHelp() {
  console.log(`
Usage: bunfun <command>

Commands:
  init      Create a new Bun project
  version   Show bunfun version
  convert   Convert an existing project to Bun
  doctor    Diagnose project for Bun compatibility
  tui       Launch TUI playground (experimental)

Options:
  --help, -h    Show this help message

Examples:
  bunfun init        # Create new project
  bunfun version     # Show bunfun version
  bunfun convert     # Convert existing project
  bunfun doctor      # Check project health
  bunfun tui         # Launch TUI interface

For more information, visit: https://github.com/involvex/bunfun
      `);
}
