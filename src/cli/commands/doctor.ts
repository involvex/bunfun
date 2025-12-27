import { existsSync } from "../../utils/fs";
import { readPackageJson } from "../../utils/pkg";
import {
  analyzeProcess,
  analyzeProcessCommand,
  type ProcessAnalysis,
} from "../../utils/process";
import * as process from "node:process";
import { writeFileSync, readFileSync } from "fs";

interface DoctorOptions {
  process?: string;
  file?: string;
  output?: string;
  format?: "json" | "text";
  watch?: boolean;
}

interface FileAnalysisResult {
  packageJson?: {
    issues: string[];
    suggestions: string[];
    score: number;
  };
  dependencies?: {
    issues: string[];
    suggestions: string[];
    score: number;
  };
  typescript?: {
    issues: string[];
    suggestions: string[];
    score: number;
  };
  projectStructure?: {
    issues: string[];
    suggestions: string[];
    score: number;
  };
}

interface DoctorResult {
  timestamp: string;
  mode: "file" | "process";
  target: string;
  summary: {
    score: number;
    status: "healthy" | "warning" | "critical";
    totalIssues: number;
    totalSuggestions: number;
  };
  analysis: {
    fileAnalysis?: FileAnalysisResult;
    processAnalysis?: ProcessAnalysis;
  };
  recommendations: string[];
  metadata: {
    nodeVersion: string;
    bunVersion: string;
    platform: string;
    architecture: string;
  };
}

export async function runDoctor(args: string[] = []): Promise<void> {
  const options = parseArguments(args);

  console.log("🩺 bunfun doctor - Project Health Analysis");
  console.log("=".repeat(50));

  try {
    const result = await performAnalysis(options);

    // Display or save results
    if (options.output) {
      await writeReportToFile(result, options.output);
      console.log(`\n📄 Report saved to: ${options.output}`);
    } else {
      displayResults(result, options.format || "text");
    }
  } catch (error) {
    console.error(
      `\n❌ Analysis failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}

function parseArguments(args: string[]): DoctorOptions {
  const options: DoctorOptions = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case "--process":
        if (!nextArg) {
          throw new Error("--process requires a command argument");
        }
        options.process = nextArg;
        i++; // Skip next argument
        break;

      case "--file":
        if (!nextArg) {
          throw new Error("--file requires a file path argument");
        }
        options.file = nextArg;
        i++; // Skip next argument
        break;

      case "--output":
        if (!nextArg) {
          throw new Error("--output requires a file path argument");
        }
        options.output = nextArg;
        i++; // Skip next argument
        break;

      case "--format":
        if (!nextArg || !["json", "text"].includes(nextArg)) {
          throw new Error('--format must be either "json" or "text"');
        }
        options.format = nextArg as "json" | "text";
        i++; // Skip next argument
        break;

      case "--watch":
        options.watch = true;
        break;

      case "--help":
      case "-h":
        showDoctorHelp();
        process.exit(0);
        break;

      default:
        if (arg && arg.startsWith("-")) {
          throw new Error(`Unknown option: ${arg}`);
        }
        // If no flags are provided, treat as a process command
        if (!options.process && !options.file) {
          options.process = arg;
        }
    }
  }

  return options;
}

function showDoctorHelp(): void {
  console.log(`
Usage: bunfun doctor [options]

Options:
  --process <command>    Analyze a running process or start one for analysis
  --file <path>          Analyze specific file (package.json, tsconfig.json, etc.)
  --output <path>        Save analysis report to file (JSON format)
  --format <json|text>   Output format (default: text for console, json for file)
  --watch                Monitor process in real-time (for process analysis)
  --help, -h             Show this help message

Examples:
  bunfun doctor                           # Check project health
  bunfun doctor --process "bun run dev"   # Analyze running process
  bunfun doctor --file package.json       # Analyze specific file
  bunfun doctor --output report.json      # Save analysis to file
  bunfun doctor --watch                   # Monitor process in real-time
  bunfun doctor --format json             # JSON output format
  `);
}

async function performAnalysis(options: DoctorOptions): Promise<DoctorResult> {
  const timestamp = new Date().toISOString();
  const metadata = {
    nodeVersion: process.version,
    bunVersion: process.versions.bun || "unknown",
    platform: process.platform,
    architecture: process.arch,
  };

  let mode: "file" | "process";
  let target: string;
  let analysis: {
    processAnalysis?: ProcessAnalysis;
    fileAnalysis?: FileAnalysisResult;
  };
  let recommendations: string[] = [];

  if (options.process) {
    mode = "process";
    target = options.process;

    console.log(`\n🔍 Analyzing process: ${target}`);

    let processAnalysis: ProcessAnalysis;

    if (options.watch) {
      // For watch mode, we need to start the process and monitor it
      console.log("⏱️  Starting process for monitoring...");
      processAnalysis = await analyzeProcessCommand(target);
    } else {
      // Try to analyze existing process or start new one
      const isPid = /^\d+$/.test(target);
      if (isPid) {
        processAnalysis = await analyzeProcess(parseInt(target));
      } else {
        processAnalysis = await analyzeProcessCommand(target);
      }
    }

    analysis = { processAnalysis };
    recommendations = processAnalysis.suggestions;
  } else {
    // File analysis mode
    mode = "file";
    target = options.file || process.cwd();

    console.log(`\n📁 Analyzing file/project: ${target}`);

    const fileAnalysis = await analyzeFile(target);
    analysis = { fileAnalysis };

    // Collect all recommendations from file analysis
    recommendations = [
      ...(fileAnalysis.packageJson?.suggestions || []),
      ...(fileAnalysis.dependencies?.suggestions || []),
      ...(fileAnalysis.typescript?.suggestions || []),
      ...(fileAnalysis.projectStructure?.suggestions || []),
    ];
  }

  // Calculate overall score and status
  const summary = calculateSummary(analysis, mode);

  return {
    timestamp,
    mode,
    target,
    summary,
    analysis,
    recommendations,
    metadata,
  };
}

async function analyzeFile(target: string): Promise<FileAnalysisResult> {
  const result: FileAnalysisResult = {};

  // Analyze package.json
  if (target.endsWith("package.json") || target === process.cwd() || !target) {
    result.packageJson = await analyzePackageJson();
  }

  // Analyze dependencies
  if (result.packageJson) {
    result.dependencies = await analyzeDependencies(result.packageJson);
  }

  // Analyze TypeScript configuration
  if (existsSync("tsconfig.json")) {
    result.typescript = await analyzeTypeScript();
  }

  // Analyze project structure
  result.projectStructure = await analyzeProjectStructure();

  return result;
}

async function analyzePackageJson(): Promise<{
  issues: string[];
  suggestions: string[];
  score: number;
}> {
  const issues: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  if (!existsSync("package.json")) {
    issues.push("No package.json found");
    score -= 30;
    return { issues, suggestions, score };
  }

  try {
    const pkg = readPackageJson();

    // Check for ES modules
    if (pkg.type !== "module") {
      issues.push('package.json is not set to ES modules (type: "module")');
      suggestions.push('Add "type": "module" to package.json');
      score -= 15;
    }

    // Check for CommonJS scripts that need conversion
    const scripts = pkg.scripts || {};
    const problematicScripts = Object.entries(scripts).filter(([, value]) => {
      const script = String(value);
      return (
        script.includes("ts-node") ||
        script.includes("nodemon") ||
        script.startsWith("npx ")
      );
    });

    if (problematicScripts.length > 0) {
      issues.push(
        `${problematicScripts.length} script(s) use legacy Node.js tooling`,
      );
      suggestions.push("Consider converting scripts to use Bun equivalents");
      score -= 10 * problematicScripts.length;
    }

    // Check for Jest (should use Bun test)
    if (
      (scripts as Record<string, string>).test?.includes("jest") ||
      (pkg.devDependencies &&
        (pkg.devDependencies as Record<string, string>).jest)
    ) {
      issues.push("Using Jest instead of Bun test");
      suggestions.push("Switch to `bun test` for faster tests");
      score -= 10;
    }

    // Check for development dependencies that might be unnecessary with Bun
    const unnecessaryDeps = ["@types/node", "@types/jest"];
    const foundUnnecessary = unnecessaryDeps.filter(
      dep =>
        pkg.devDependencies &&
        (pkg.devDependencies as Record<string, string>)[dep],
    );

    if (foundUnnecessary.length > 0) {
      suggestions.push(
        `Consider removing unnecessary type dependencies: ${foundUnnecessary.join(", ")}`,
      );
      score -= 5;
    }
  } catch (error) {
    issues.push(
      `Failed to read package.json: ${error instanceof Error ? error.message : String(error)}`,
    );
    score -= 20;
  }

  return { issues, suggestions, score };
}

async function analyzeDependencies(packageJsonAnalysis: {
  issues: string[];
  suggestions: string[];
  score: number;
}): Promise<{
  issues: string[];
  suggestions: string[];
  score: number;
}> {
  const issues: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  if (!packageJsonAnalysis || packageJsonAnalysis.issues.length > 0) {
    score -= 20;
    return { issues, suggestions, score };
  }
  try {
    // Check for outdated packages (simplified check)
    const outdatedPackages: string[] = [];
    // This would ideally use npm outdated or similar, but for now we'll skip
    // as it requires network access and additional complexity

    if (outdatedPackages.length > 0) {
      issues.push(`Found ${outdatedPackages.length} outdated packages`);
      suggestions.push("Consider updating dependencies to latest versions");
      score -= 5 * outdatedPackages.length;
    }

    // Check for potential security vulnerabilities (simplified)
    const securityIssues: string[] = [];
    // This would ideally use npm audit or similar tools

    if (securityIssues.length > 0) {
      issues.push(`Found ${securityIssues.length} potential security issues`);
      suggestions.push("Run security audit and update vulnerable packages");
      score -= 10 * securityIssues.length;
    }
  } catch (error) {
    issues.push(
      `Failed to analyze dependencies: ${error instanceof Error ? error.message : String(error)}`,
    );
    score -= 15;
  }

  return { issues, suggestions, score };
}

async function analyzeTypeScript(): Promise<{
  issues: string[];
  suggestions: string[];
  score: number;
}> {
  const issues: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  try {
    const tsconfig = JSON.parse(readFileSync("tsconfig.json", "utf-8"));

    // Check for modern TypeScript features
    if (
      !tsconfig.compilerOptions?.target ||
      tsconfig.compilerOptions.target < "ES2020"
    ) {
      issues.push("TypeScript target is set to an older version");
      suggestions.push(
        "Consider updating TypeScript target to ES2020 or later",
      );
      score -= 10;
    }

    // Check for strict mode
    if (!tsconfig.compilerOptions?.strict) {
      suggestions.push("Enable strict mode in TypeScript configuration");
      score -= 5;
    }
  } catch (error) {
    issues.push(
      `Failed to read or parse tsconfig.json: ${error instanceof Error ? error.message : String(error)}`,
    );
    score -= 10;
  }

  return { issues, suggestions, score };
}

async function analyzeProjectStructure(): Promise<{
  issues: string[];
  suggestions: string[];
  score: number;
}> {
  const issues: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  // Check for lockfiles
  const lockfiles = ["package-lock.json", "yarn.lock", "pnpm-lock.yaml"];
  const foundLockfiles = lockfiles.filter(lockfile => existsSync(lockfile));

  if (foundLockfiles.length > 0) {
    issues.push(`Found legacy lockfile(s): ${foundLockfiles.join(", ")}`);
    suggestions.push("Remove old lockfiles and use bun.lock instead");
    score -= 10;
  }

  // Check for bun.lock
  if (!existsSync("bun.lock")) {
    suggestions.push("No bun.lock found - run `bun install` to generate one");
  }

  // Check for common configuration files
  const configFiles = [".gitignore", "README.md"];
  const missingConfigs = configFiles.filter(file => !existsSync(file));

  if (missingConfigs.length > 0) {
    suggestions.push(`Consider adding: ${missingConfigs.join(", ")}`);
  }

  // Check for Bun-specific files
  if (!existsSync("bunfig.toml")) {
    suggestions.push(
      "Consider adding bunfig.toml for Bun-specific configuration",
    );
  }

  return { issues, suggestions, score };
}

function calculateSummary(
  analysis: {
    processAnalysis?: ProcessAnalysis;
    fileAnalysis?: FileAnalysisResult;
  },
  mode: string,
): {
  score: number;
  status: "healthy" | "warning" | "critical";
  totalIssues: number;
  totalSuggestions: number;
} {
  let totalScore = 0;
  let totalIssues = 0;
  let totalSuggestions = 0;
  let analysisCount = 0;

  if (mode === "process") {
    const processAnalysis = analysis.processAnalysis;
    if (processAnalysis) {
      totalScore += processAnalysis.score;
      totalIssues += processAnalysis.issues.length;
      totalSuggestions += processAnalysis.suggestions.length;
    }
    analysisCount = 1;
  } else {
    const fileAnalysis = analysis.fileAnalysis;

    if (fileAnalysis?.packageJson) {
      totalScore += fileAnalysis.packageJson.score;
      totalIssues += fileAnalysis.packageJson.issues.length;
      totalSuggestions += fileAnalysis.packageJson.suggestions.length;
      analysisCount++;
    }

    if (fileAnalysis?.dependencies) {
      totalScore += fileAnalysis.dependencies.score;
      totalIssues += fileAnalysis.dependencies.issues.length;
      totalSuggestions += fileAnalysis.dependencies.suggestions.length;
      analysisCount++;
    }

    if (fileAnalysis?.typescript) {
      totalScore += fileAnalysis.typescript.score;
      totalIssues += fileAnalysis.typescript.issues.length;
      totalSuggestions += fileAnalysis.typescript.suggestions.length;
      analysisCount++;
    }

    if (fileAnalysis?.projectStructure) {
      totalScore += fileAnalysis.projectStructure.score;
      totalIssues += fileAnalysis.projectStructure.issues.length;
      totalSuggestions += fileAnalysis.projectStructure.suggestions.length;
      analysisCount++;
    }
  }

  const averageScore =
    analysisCount > 0 ? Math.round(totalScore / analysisCount) : 0;

  let status: "healthy" | "warning" | "critical";
  if (averageScore >= 80) {
    status = "healthy";
  } else if (averageScore >= 60) {
    status = "warning";
  } else {
    status = "critical";
  }

  return {
    score: averageScore,
    status,
    totalIssues,
    totalSuggestions,
  };
}

function displayResults(result: DoctorResult, format: "json" | "text"): void {
  if (format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    displayTextResults(result);
  }
}

function displayTextResults(result: DoctorResult): void {
  console.log(`\nTarget: ${result.target}`);
  console.log(
    `Mode: ${result.mode === "file" ? "File Analysis" : "Process Analysis"}`,
  );
  console.log(`Timestamp: ${new Date(result.timestamp).toLocaleString()}`);

  console.log(
    `\n📊 Overall Score: ${result.summary.score}/100 (${result.summary.status.toUpperCase()})`,
  );

  if (result.mode === "file") {
    displayFileAnalysisResults(result.analysis.fileAnalysis!);
  } else {
    displayProcessAnalysisResults(result.analysis.processAnalysis!);
  }

  if (result.recommendations.length > 0) {
    console.log("\n💡 Recommendations:");
    result.recommendations.slice(0, 5).forEach((rec, index) => {
      console.log(`  ${index + 1}. ${rec}`);
    });

    if (result.recommendations.length > 5) {
      console.log(`  ... and ${result.recommendations.length - 5} more`);
    }
  }

  if (result.summary.status !== "healthy") {
    console.log("\n🔧 Run `bunfun convert` to fix issues automatically!");
  }
}

function displayFileAnalysisResults(fileAnalysis: FileAnalysisResult): void {
  console.log("\n📋 File Analysis:");

  if (fileAnalysis.packageJson) {
    const pkg = fileAnalysis.packageJson;
    const status = pkg.score >= 80 ? "✅" : pkg.score >= 60 ? "⚠️" : "❌";
    console.log(`  • Package.json: ${pkg.score}/100 ${status}`);
    if (pkg.issues.length > 0) {
      pkg.issues.forEach(issue => console.log(`    - ${issue}`));
    }
  }

  if (fileAnalysis.dependencies) {
    const deps = fileAnalysis.dependencies;
    const status = deps.score >= 80 ? "✅" : deps.score >= 60 ? "⚠️" : "❌";
    console.log(`  • Dependencies: ${deps.score}/100 ${status}`);
    if (deps.issues.length > 0) {
      deps.issues.forEach(issue => console.log(`    - ${issue}`));
    }
  }

  if (fileAnalysis.typescript) {
    const ts = fileAnalysis.typescript;
    const status = ts.score >= 80 ? "✅" : ts.score >= 60 ? "⚠️" : "❌";
    console.log(`  • TypeScript: ${ts.score}/100 ${status}`);
    if (ts.issues.length > 0) {
      ts.issues.forEach(issue => console.log(`    - ${issue}`));
    }
  }

  if (fileAnalysis.projectStructure) {
    const struct = fileAnalysis.projectStructure;
    const status = struct.score >= 80 ? "✅" : struct.score >= 60 ? "⚠️" : "❌";
    console.log(`  • Project Structure: ${struct.score}/100 ${status}`);
    if (struct.issues.length > 0) {
      struct.issues.forEach(issue => console.log(`    - ${issue}`));
    }
  }
}

function displayProcessAnalysisResults(processAnalysis: ProcessAnalysis): void {
  console.log("\n🖥️  Process Analysis:");

  const metrics = processAnalysis.metrics;
  console.log(`  • Process ID: ${metrics.pid}`);
  console.log(`  • Status: ${metrics.status}`);
  console.log(`  • Uptime: ${formatUptime(metrics.uptime)}`);

  console.log(
    `  • Memory Usage: ${(metrics.memory.rss / (1024 * 1024)).toFixed(2)} MB`,
  );
  if (metrics.memory.heapTotal > 0) {
    const heapPercent =
      (metrics.memory.heapUsed / metrics.memory.heapTotal) * 100;
    console.log(
      `  • Heap Usage: ${heapPercent.toFixed(1)}% (${(metrics.memory.heapUsed / (1024 * 1024)).toFixed(2)} MB)`,
    );
  }

  console.log(`  • CPU Usage: ${metrics.cpu.usage.toFixed(1)}%`);

  if (processAnalysis.dependencies.length > 0) {
    console.log(
      `  • Native Dependencies: ${processAnalysis.dependencies.length}`,
    );
  }

  if (processAnalysis.issues.length > 0) {
    console.log("\n🚨 Issues found:");
    processAnalysis.issues.forEach(issue => console.log(`  • ${issue}`));
  }
}

function formatUptime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  } else if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  } else if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  } else {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    return `${days}d ${hours}h`;
  }
}

async function writeReportToFile(
  result: DoctorResult,
  outputPath: string,
): Promise<void> {
  const report = JSON.stringify(result, null, 2);
  writeFileSync(outputPath, report);
}
