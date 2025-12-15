import { detectPackageManager } from "../../utils/detect";
import { readPackageJson, writePackageJson } from "../../utils/pkg";
import { existsSync, unlinkSync } from "../../utils/fs";
import { type ConversionOptions } from "../../core";

interface ConvertOptions {
  rewriteImports?: boolean;
  convertTooling?: boolean;
  removeLockfiles?: boolean;
  generateBunLock?: boolean;
}

export async function runConvert(options: ConvertOptions = {}) {
  console.log("🔄 bunfun converter");
  console.log("This will convert the current project to Bun.\n");

  // Detect current package manager
  const currentManager = detectPackageManager();

  if (!currentManager) {
    console.log(
      "📦 No package manager detected. This doesn't seem to be a Node.js project.",
    );
    console.log(
      "Are you sure you want to convert this directory to a Bun project?",
    );

    const confirm = await confirmPrompt("Continue anyway? (y/N): ");
    if (!confirm) {
      console.log("❌ Conversion cancelled.");
      return;
    }
  } else {
    console.log(`📦 Detected package manager: ${currentManager}`);
  }

  // Get conversion options
  const conversionOptions = await getConversionOptions(options);

  // Start conversion process
  await convertProject(currentManager, conversionOptions);

  console.log("\n✨ Conversion completed!");
  console.log("\nNext steps:");
  console.log("  bun install");
  console.log("  bun run dev");
  console.log("\n🎉 Welcome to Bun!");
}

async function getConversionOptions(
  options: ConvertOptions,
): Promise<ConversionOptions> {
  const defaults: ConversionOptions = {
    rewriteImports: false,
    convertTooling: false,
    removeLockfiles: true,
    generateBunLock: true,
  };

  // Override with provided options
  const finalOptions = { ...defaults, ...options };

  // Interactive prompts for missing options
  if (options.rewriteImports === undefined) {
    finalOptions.rewriteImports = await confirmPrompt(
      "Rewrite CommonJS imports to ES modules? (y/N): ",
    );
  }

  if (options.convertTooling === undefined) {
    finalOptions.convertTooling = await confirmPrompt(
      "Convert development tooling (ts-node → bun run, etc.)? (y/N): ",
    );
  }

  if (options.removeLockfiles === undefined) {
    finalOptions.removeLockfiles = await confirmPrompt(
      "Remove old lockfiles (package-lock.json, yarn.lock, etc.)? (Y/n): ",
    );
    if (finalOptions.removeLockfiles === undefined)
      finalOptions.removeLockfiles = true;
  }

  if (options.generateBunLock === undefined) {
    finalOptions.generateBunLock = await confirmPrompt(
      "Generate bun.lock automatically? (Y/n): ",
    );
    if (finalOptions.generateBunLock === undefined)
      finalOptions.generateBunLock = true;
  }

  return finalOptions;
}

async function convertProject(
  packageManager: string | null,
  options: ConversionOptions,
) {
  console.log("\n🔄 Starting conversion...");

  // Step 1: Read and convert package.json
  console.log("📄 Converting package.json...");
  await convertPackageJson();

  // Step 2: Remove lockfiles
  if (options.removeLockfiles) {
    console.log("🗑️  Removing old lockfiles...");
    await removeLockfiles();
  }

  // Step 3: Rewrite imports if requested
  if (options.rewriteImports) {
    console.log("📝 Rewriting imports...");
    await rewriteImports();
  }

  // Step 4: Convert tooling if requested
  if (options.convertTooling) {
    console.log("🔧 Converting development tooling...");
    await convertTooling();
  }

  // Step 5: Generate bun.lock
  if (options.generateBunLock) {
    console.log("🔒 Generating bun.lock...");
    await generateBunLock();
  }
}

async function convertPackageJson() {
  try {
    const pkg = readPackageJson();

    // Convert scripts from npm/yarn to Bun equivalents
    if (pkg.scripts) {
      console.log("  Converting scripts...");
      pkg.scripts = convertScripts(pkg.scripts as Record<string, string>);
    }

    // Add Bun-specific configurations
    pkg.type = pkg.type || "module";

    // Update test script to use Bun test
    if (pkg.scripts) {
      const scripts = pkg.scripts as Record<string, string>;
      if (scripts.test && !scripts.test.includes("bun test")) {
        scripts.test = "bun test";
      }
    }

    // Remove potentially problematic fields
    delete pkg.engines; // Bun has its own engine handling

    writePackageJson(pkg);
    console.log("  ✅ package.json converted");
  } catch (error) {
    console.error("  ❌ Failed to convert package.json:", error);
  }
}

function convertScripts(
  scripts: Record<string, string>,
): Record<string, string> {
  const conversions: Record<string, string> = {
    // Basic command conversions
    start: "bun run start",
    dev: "bun run dev",
    build: "bun run build",
    test: "bun test",

    // Development server conversions
    serve: "bun run serve",
    "serve:dev": "bun run serve:dev",

    // Common patterns
    node: "bun run",
    nodemon: "bun --watch",
    "ts-node": "bun run",
    tsx: "bun run",

    // Build tools
    webpack: "bun run webpack",
    rollup: "bun run rollup",
    vite: "bun run vite",
    esbuild: "bun run esbuild",

    // Linters and formatters
    eslint: "bun run eslint",
    prettier: "bun run prettier",
    lint: "bun run lint",
    format: "bun run format",

    // Database
    "prisma:generate": "bun run prisma:generate",
    "prisma:migrate": "bun run prisma:migrate",
    "db:migrate": "bun run db:migrate",
    "db:seed": "bun run db:seed",
  };

  const converted: Record<string, string> = {};

  for (const [key, value] of Object.entries(scripts)) {
    let newValue = value;

    // Direct replacements
    for (const [pattern, replacement] of Object.entries(conversions)) {
      if (value.includes(pattern)) {
        newValue = value.replace(new RegExp(pattern, "g"), replacement);
      }
    }

    // Handle common patterns
    if (value.startsWith("npx ")) {
      newValue = value.replace(/^npx /, "bunx ");
    }

    if (
      value.startsWith("npm run ") ||
      value.startsWith("yarn ") ||
      value.startsWith("pnpm ")
    ) {
      newValue = value.replace(/^(npm run |yarn |pnpm )/, "bun run ");
    }

    // Handle ts-node specific conversions
    if (value.includes("ts-node")) {
      newValue = value.replace(/ts-node\s+/g, "bun run ").replace(/\.ts$/, "");
    }

    // Handle nodemon conversions
    if (value.includes("nodemon")) {
      newValue = value
        .replace(/nodemon\s+/g, "bun --watch ")
        .replace(/\.js$/, "");
    }

    converted[key] = newValue;
  }

  return converted;
}

async function removeLockfiles() {
  const lockfiles = [
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "npm-shrinkwrap.json",
    ".package-lock.json",
  ];

  for (const lockfile of lockfiles) {
    if (existsSync(lockfile)) {
      try {
        unlinkSync(lockfile);
        console.log(`  Removed ${lockfile}`);
      } catch (error) {
        console.error(`  Failed to remove ${lockfile}:`, error);
      }
    }
  }
}

async function rewriteImports() {
  // This is a simplified implementation
  // In a real implementation, you'd want to use a proper AST parser
  console.log("  📝 Import rewriting is not yet implemented");
  console.log("  This feature requires more sophisticated file parsing.");
}

async function convertTooling() {
  console.log("  🔧 Converting development tooling...");

  // Check for common development dependencies that can be replaced
  try {
    const pkg = readPackageJson();
    const devDeps = pkg.devDependencies || {};

    const conversions: Record<string, string> = {
      "ts-node": "Use `bun run <script>` instead",
      nodemon: "Use `bun --watch <script>` instead",
      jest: "Use `bun test` instead",
      "ts-jest": "Use `bun test` instead",
      "@types/jest": "Use `bun test` instead",
      eslint: "Consider using `bun run eslint` or removing if not needed",
      prettier: "Consider using `bun run prettier` or removing if not needed",
    };

    for (const [dep, message] of Object.entries(conversions)) {
      if ((devDeps as Record<string, string>)[dep]) {
        console.log(`  💡 ${dep}: ${message}`);
      }
    }
  } catch (error) {
    console.error("  Failed to analyze dependencies:", error);
  }
}

async function generateBunLock() {
  try {
    // This would typically run `bun install` to generate the lockfile
    console.log("  🔒 bun.lock will be generated when you run `bun install`");
  } catch (error) {
    console.error("  Failed to generate bun.lock:", error);
  }
}

// Simple prompt functions (can be enhanced with better TUI later)
async function confirmPrompt(message: string): Promise<boolean> {
  console.log(message);
  return false; // Simplified for now
}
