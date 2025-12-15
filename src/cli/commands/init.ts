import {
  PROJECT_TEMPLATES,
  COMMON_LIBRARIES,
  validateProjectName,
  slugify,
  type ProjectConfig,
  type Template,
} from "../../core";
import { writeFile, ensureDir, existsSync } from "../../utils/fs";

interface CreateOptions {
  name?: string;
  template?: string;
  typescript?: boolean;
  libraries?: string[];
  dockerfile?: boolean;
  directory?: string;
}

export async function runInit(options: CreateOptions = {}) {
  console.log("🎉 Welcome to bunfun!");
  console.log("🚀 Let's create a new Bun project.\n");

  // Get project configuration
  const config = await getProjectConfig(options);

  // Validate project name
  const validation = validateProjectName(config.name);
  if (!validation.valid) {
    console.error(`❌ ${validation.error}`);
    process.exit(1);
  }

  // Check if directory exists
  const projectDir = config.name;
  if (existsSync(projectDir)) {
    console.error(`❌ Directory "${projectDir}" already exists`);
    process.exit(1);
  }

  // Create project
  await createProject(config);

  console.log(`\n✨ Project "${config.name}" created successfully!`);
  console.log(`\nTo get started:`);
  console.log(`  cd ${config.name}`);
  console.log(`  bun install`);
  console.log(`  bun run dev`);
  console.log(`\n🎉 Happy coding with Bun!`);
}

async function getProjectConfig(options: CreateOptions): Promise<
  ProjectConfig & {
    template: Template;
    selectedLibraries: Record<string, string>[];
  }
> {
  // Project name
  let projectName = options.name;
  if (!projectName) {
    projectName = await prompt("Project name: ");
  }

  // Template selection
  let template: Template = PROJECT_TEMPLATES[0]!; // Default fallback
  if (options.template) {
    const found = PROJECT_TEMPLATES.find(t => t.id === options.template);
    if (found) template = found;
  } else {
    console.log("\n📋 Select a project template:");
    PROJECT_TEMPLATES.forEach((tpl, index) => {
      console.log(`  ${index + 1}. ${tpl.name} - ${tpl.description}`);
    });

    const choice = await prompt("Choose template (1-4): ");
    const index = parseInt(choice) - 1;
    if (index >= 0 && index < PROJECT_TEMPLATES.length) {
      template = PROJECT_TEMPLATES[index]!;
    }
  }

  // TypeScript option
  let useTypeScript = options.typescript;
  if (useTypeScript === undefined) {
    const tsChoice = await confirm("Use TypeScript? (y/N): ");
    useTypeScript = tsChoice;
  }

  // Common libraries
  let selectedLibraries: Record<string, string>[] = [];
  if (options.libraries) {
    selectedLibraries = options.libraries
      .map(name => COMMON_LIBRARIES[name as keyof typeof COMMON_LIBRARIES])
      .filter(Boolean);
  } else {
    console.log("\n📦 Common libraries (optional):");
    const libNames = Object.keys(COMMON_LIBRARIES);
    for (let i = 0; i < libNames.length; i += 3) {
      const row = libNames.slice(i, i + 3);
      console.log(
        `  ${row.map((name, j) => `${i + j + 1}. ${name}`).join("    ")}`,
      );
    }

    const libChoice = await prompt(
      "Select libraries (comma-separated numbers, or press Enter to skip): ",
    );
    if (libChoice.trim()) {
      const indices = libChoice
        .split(",")
        .map(s => parseInt(s.trim()) - 1)
        .filter(i => i >= 0);
      selectedLibraries = indices.map(i =>
        libNames[i]
          ? COMMON_LIBRARIES[libNames[i] as keyof typeof COMMON_LIBRARIES]
          : undefined,
      ) as Record<string, string>[];
    }
  }

  // Dockerfile option
  let addDockerfile = options.dockerfile;
  if (addDockerfile === undefined) {
    addDockerfile = await confirm("Add Dockerfile? (y/N): ");
  }

  return {
    name: slugify(projectName),
    description: `${template.description} created with bunfun`,
    version: "0.1.0",
    private: true,
    type: "module",
    template,
    selectedLibraries,
    scripts: {
      ...template.scripts,
      ...(useTypeScript && { build: "tsc" }),
      ...(addDockerfile && {
        "docker:build": "docker build -t .",
        "docker:run": "docker run -p 3000:3000 .",
      }),
    },
    dependencies: {
      ...template.dependencies,
      ...Object.fromEntries(
        selectedLibraries.map(lib => [lib.name, lib.version]),
      ),
    },
    devDependencies: {
      ...template.devDependencies,
      ...(useTypeScript && {
        typescript: "^5.0.0",
        "@types/node": "^20.0.0",
      }),
      ...(addDockerfile && {
        "@types/dockerode": "^3.3.0",
      }),
    },
  };
}

async function createProject(
  config: ProjectConfig & {
    template: Template;
    selectedLibraries: Record<string, string>[];
  },
) {
  const projectDir = config.name;

  // Create project directory
  ensureDir(projectDir);

  // Generate package.json
  const packageJson = {
    name: config.name,
    version: config.version,
    description: config.description,
    private: config.private,
    type: config.type,
    scripts: config.scripts,
    dependencies: config.dependencies,
    devDependencies: config.devDependencies,
  };

  writeFile(
    `${projectDir}/package.json`,
    JSON.stringify(packageJson, null, 2) + "\n",
  );

  // Generate template files
  for (const file of config.template.files) {
    let content = file.content;

    // Replace placeholders
    content = content
      .replace(/\{projectName\}/g, config.name)
      .replace(/\{projectDescription\}/g, config.description || "");

    writeFile(`${projectDir}/${file.path}`, content);
  }

  // Generate additional files
  await generateAdditionalFiles(config, projectDir);

  // Create .gitignore
  const gitignore = `# Dependencies
node_modules/
bun.lock

# Build outputs
dist/
build/
*.tsbuildinfo

# Environment files
.env
.env.local
.env.production

# IDE files
.vscode/
.idea/
*.swp
*.swo

# OS files
.DS_Store
Thumbs.db

# Logs
*.log
logs/

# Coverage
coverage/
.nyc_output/

# Cache
.cache/
.tmp/
.temp/

# Docker
.dockerignore
`;
  writeFile(`${projectDir}/.gitignore`, gitignore);

  // Generate Dockerfile if requested
  if (config.scripts?.["docker:build"]) {
    const dockerfile = `FROM oven/bun:1.0-alpine

WORKDIR /app

# Install dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy source code
COPY . .

# Build the application
RUN bun run build

EXPOSE 3000

CMD ["bun", "run", "start"]
`;
    writeFile(`${projectDir}/Dockerfile`, dockerfile);
    writeFile(`${projectDir}/.dockerignore`, gitignore);
  }

  // Generate TypeScript config if requested
  if (config.devDependencies?.typescript) {
    const tsconfig = {
      compilerOptions: {
        target: "ES2020",
        module: "ESNext",
        moduleResolution: "node",
        allowImportingTsExtensions: true,
        resolveJsonModule: true,
        isolatedModules: true,
        noEmit: true,
        strict: true,
        skipLibCheck: true,
        esModuleInterop: true,
        forceConsistentCasingInFileNames: true,
      },
      include: ["src/**/*"],
      exclude: ["node_modules", "dist"],
    };
    writeFile(
      `${projectDir}/tsconfig.json`,
      JSON.stringify(tsconfig, null, 2) + "\n",
    );
  }
}

async function generateAdditionalFiles(
  config: ProjectConfig & {
    template: Template;
    selectedLibraries: Record<string, string>[];
  },
  projectDir: string,
) {
  // Generate additional files based on template and libraries
  const hasReact = config.dependencies?.react;
  const hasVite = config.devDependencies?.vite;

  // Generate Vite config for React projects
  if (hasReact && hasVite) {
    const viteConfig = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: 'localhost'
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  }
})
`;
    writeFile(`${projectDir}/vite.config.ts`, viteConfig);
  }
}

// Simple prompt functions for now (can be enhanced with better TUI later)
async function prompt(message: string): Promise<string> {
  console.log(message);
  return "my-bun-project"; // Simplified for now
}

async function confirm(message: string): Promise<boolean> {
  console.log(message);
  return false; // Simplified for now
}
