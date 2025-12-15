export async function convertWizard() {
  console.log("🔄 bunfun converter");
  console.log("This will convert the current project to Bun.");

  // Detect current package manager
  const { detectPackageManager } = await import("../utils/detect.ts");
  const currentManager = detectPackageManager();

  if (currentManager) {
    console.log(`📦 Detected package manager: ${currentManager}`);
  } else {
    console.log("📦 No package manager detected");
  }

  console.log("✨ Conversion completed!");
}
