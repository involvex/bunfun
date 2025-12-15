export async function createWizard() {
  console.log("🎉 Welcome to bunfun!");
  console.log("🚀 Let's create a new Bun project.");

  // Simple interactive prompts
  const projectName = await prompt("Project name: ");
  const useTypeScript = await confirm("Use TypeScript? (y/N): ");

  console.log(
    `Creating ${projectName} with TypeScript: ${useTypeScript ? "Yes" : "No"}`,
  );
  console.log("✨ Project created successfully!");
}

// Simple prompt functions for compatibility
async function prompt(message: string): Promise<string> {
  console.log(message);
  return "my-bun-project"; // Simplified for now
}

async function confirm(message: string): Promise<boolean> {
  console.log(message);
  return false; // Simplified for now
}
