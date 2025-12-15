import { existsSync } from "../../utils/fs";
import { readPackageJson } from "../../utils/pkg";

interface DoctorResult {
  score: number;
  issues: string[];
  suggestions: string[];
  bunReady: boolean;
}

export async function runDoctor() {
  console.log("🩺 bunfun doctor");
  console.log("Checking if your project is Bun-ready...\n");

  const result = await diagnoseProject();

  // Display results
  console.log(`📊 Bun Readiness Score: ${result.score}/100`);
  console.log(
    result.bunReady
      ? "✅ Your project is Bun-ready!"
      : "❌ Your project needs some work to be Bun-ready",
  );

  if (result.issues.length > 0) {
    console.log("\n🚨 Issues found:");
    for (const issue of result.issues) {
      console.log(`  • ${issue}`);
    }
  }

  if (result.suggestions.length > 0) {
    console.log("\n💡 Suggestions:");
    for (const suggestion of result.suggestions) {
      console.log(`  • ${suggestion}`);
    }
  }

  if (!result.bunReady) {
    console.log("\n🔧 Run `bunfun convert` to fix these issues automatically!");
  }
}

async function diagnoseProject(): Promise<DoctorResult> {
  const issues: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  // Check if package.json exists
  if (!existsSync("package.json")) {
    issues.push("No package.json found");
    score -= 30;
  } else {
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

      // Check for TypeScript configuration
      if (
        (pkg.dependencies &&
          (pkg.dependencies as Record<string, string>).typescript) ||
        (pkg.devDependencies &&
          (pkg.devDependencies as Record<string, string>).typescript)
      ) {
        if (!existsSync("tsconfig.json")) {
          suggestions.push(
            "Consider adding tsconfig.json for TypeScript projects",
          );
        }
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
    } catch {
      issues.push("Failed to read package.json");
      score -= 20;
    }
  }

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

  // Determine if project is Bun-ready
  const bunReady = score >= 80 && issues.length === 0;

  return {
    score: Math.max(0, score),
    issues,
    suggestions,
    bunReady,
  };
}
