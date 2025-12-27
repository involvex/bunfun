export async function run() {
  const args = process.argv.slice(2);
  const command = args[0];

  console.log("🎉 bunfun - Interactive Bun project creator & converter v0.1.0");
  console.log("=".repeat(50));

  // Show help if no command provided or if help explicitly requested
  if (!command || command === "--help" || command === "-h") {
    const { showHelp } = await import("./commands/help");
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
        await runDoctor(args.slice(1));
      }
      break;
    case "serve":
      {
        const { runServe } = await import("./commands/serve");
        await runServe(3030, args.slice(1));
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
