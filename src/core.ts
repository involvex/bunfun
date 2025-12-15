// Core utilities and shared logic for bunfun

export interface ProjectConfig {
  name: string;
  description?: string;
  version?: string;
  author?: string;
  license?: string;
  private?: boolean;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  type?: string;
  engines?: Record<string, string>;
  keywords?: string[];
}

export interface Template {
  id: string;
  name: string;
  description: string;
  category: "empty" | "web" | "api" | "fullstack";
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
  files: FileTemplate[];
}

export interface FileTemplate {
  path: string;
  content: string;
  isTemplate?: boolean;
}

export interface ConversionOptions {
  rewriteImports: boolean;
  convertTooling: boolean;
  removeLockfiles: boolean;
  generateBunLock: boolean;
}

// Common project templates
export const PROJECT_TEMPLATES: Template[] = [
  {
    id: "empty",
    name: "Empty",
    description: "Minimal Bun project with basic setup",
    category: "empty",
    dependencies: {},
    devDependencies: {},
    scripts: {
      dev: "bun run src/index.ts",
      start: "bun run src/index.ts",
      build: 'echo "No build step"',
      test: "bun test",
    },
    files: [
      {
        path: "src/index.ts",
        content: "console.log('Hello from Bun! 🐰');\n",
      },
      {
        path: "README.md",
        content:
          "# {projectName}\n\n{projectDescription}\n\n## Scripts\n\n- `bun run dev` - Start development server\n- `bun run start` - Start production server\n- `bun test` - Run tests\n",
      },
    ],
  },
  {
    id: "web",
    name: "Web App",
    description: "Modern web application with React/Vite",
    category: "web",
    dependencies: {
      react: "^18.2.0",
      "react-dom": "^18.2.0",
    },
    devDependencies: {
      "@types/react": "^18.2.0",
      "@types/react-dom": "^18.2.0",
      typescript: "^5.0.0",
      vite: "^4.4.0",
      "@vitejs/plugin-react": "^4.0.0",
    },
    scripts: {
      dev: "vite",
      build: "vite build",
      preview: "vite preview",
      test: "bun test",
    },
    files: [
      {
        path: "src/index.tsx",
        content:
          "import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App';\n\nconst container = document.getElementById('root')!;\nconst root = createRoot(container);\nroot.render(<App />);\n",
      },
      {
        path: "src/App.tsx",
        content:
          "import React from 'react';\n\nfunction App() {\n  return (\n    <div>\n      <h1>Hello from Bun! 🐰</h1>\n      <p>Web app template</p>\n    </div>\n  );\n}\n\nexport default App;\n",
      },
      {
        path: "index.html",
        content:
          '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>{projectName}</title>\n</head>\n<body>\n  <div id="root"></div>\n  <script type="module" src="/src/index.tsx"></script>\n</body>\n</html>\n',
      },
      {
        path: "vite.config.ts",
        content:
          "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\nexport default defineConfig({\n  plugins: [react()]\n});\n",
      },
    ],
  },
  {
    id: "api",
    name: "API Server",
    description: "RESTful API server with Elysia or Hono",
    category: "api",
    dependencies: {
      elysia: "^0.7.0",
    },
    devDependencies: {
      typescript: "^5.0.0",
      "@types/node": "^20.0.0",
    },
    scripts: {
      dev: "elysia src/index.ts",
      build: "tsc",
      start: "node dist/index.js",
      test: "bun test",
    },
    files: [
      {
        path: "src/index.ts",
        content:
          "import { Elysia } from 'elysia';\n\nconst app = new Elysia()\n  .get('/', () => 'Hello from Bun! 🐰')\n  .get('/api/health', () => ({ status: 'ok' }))\n  .listen(3000);\n\nconsole.log('🦊 Elysia is running at', app.server?.hostname + ':' + app.server?.port);\n",
      },
    ],
  },
  {
    id: "fullstack",
    name: "Fullstack",
    description: "Full-stack application with API and web client",
    category: "fullstack",
    dependencies: {
      react: "^18.2.0",
      "react-dom": "^18.2.0",
      elysia: "^0.7.0",
    },
    devDependencies: {
      "@types/react": "^18.2.0",
      "@types/react-dom": "^18.2.0",
      typescript: "^5.0.0",
      vite: "^4.4.0",
      "@vitejs/plugin-react": "^4.0.0",
      "@types/node": "^20.0.0",
    },
    scripts: {
      dev: 'concurrently "bun run dev:api" "bun run dev:web"',
      "dev:api": "elysia src/server/index.ts",
      "dev:web": "vite",
      build: "bun run build:api && bun run build:web",
      "build:api": "tsc",
      "build:web": "vite build",
      start: "node dist/server/index.js",
      test: "bun test",
    },
    files: [
      {
        path: "src/server/index.ts",
        content:
          "import { Elysia } from 'elysia';\n\nconst app = new Elysia()\n  .get('/api/health', () => ({ status: 'ok' }))\n  .get('/api/users', () => [{ id: 1, name: 'John' }])\n  .listen(3000);\n\nconsole.log('🦊 API server running at', app.server?.hostname + ':' + app.server?.port);\n",
      },
      {
        path: "src/client/index.tsx",
        content:
          "import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App';\n\nconst container = document.getElementById('root')!;\nconst root = createRoot(container);\nroot.render(<App />);\n",
      },
      {
        path: "src/client/App.tsx",
        content:
          "import React, { useState, useEffect } from 'react';\n\ninterface User {\n  id: number;\n  name: string;\n}\n\nfunction App() {\n  const [users, setUsers] = useState<User[]>([]);\n\n  useEffect(() => {\n    fetch('http://localhost:3000/api/users')\n      .then(res => res.json())\n      .then(setUsers)\n      .catch(console.error);\n  }, []);\n\n  return (\n    <div>\n      <h1>Fullstack Bun App 🐰</h1>\n      <ul>\n        {users.map(user => (\n          <li key={user.id}>{user.name}</li>\n        ))}\n      </ul>\n    </div>\n  );\n}\n\nexport default App;\n",
      },
    ],
  },
];

// Common libraries for selection
export const COMMON_LIBRARIES = {
  Elysia: { name: "elysia", version: "^0.7.0", category: "web-framework" },
  Hono: { name: "hono", version: "^3.0.0", category: "web-framework" },
  "Drizzle ORM": {
    name: "drizzle-orm",
    version: "^0.27.0",
    category: "database",
  },
  Prisma: { name: "@prisma/client", version: "^5.0.0", category: "database" },
  "Tailwind CSS": {
    name: "tailwindcss",
    version: "^3.3.0",
    category: "styling",
  },
  Zod: { name: "zod", version: "^3.22.0", category: "validation" },
  Jest: { name: "jest", version: "^29.0.0", category: "testing" },
  Vitest: { name: "vitest", version: "^0.34.0", category: "testing" },
};

// Utility functions
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function validateProjectName(name: string): {
  valid: boolean;
  error?: string;
} {
  if (!name) {
    return { valid: false, error: "Project name is required" };
  }

  if (name.length > 214) {
    return {
      valid: false,
      error: "Project name must be less than 214 characters",
    };
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    return {
      valid: false,
      error:
        "Project name can only contain letters, numbers, dots, underscores, and hyphens",
    };
  }

  if (name.startsWith(".") || name.startsWith("_")) {
    return {
      valid: false,
      error: "Project name cannot start with a dot or underscore",
    };
  }

  const reservedNames = [
    "node_modules",
    ".git",
    ".svn",
    "build",
    "dist",
    "coverage",
    ".idea",
    ".vscode",
    ".history",
    ".sass-cache",
    ".tmp",
    ".cache",
    "config",
    "test",
    "tests",
    "spec",
    "specs",
  ];

  if (reservedNames.includes(name)) {
    return { valid: false, error: `Project name "${name}" is reserved` };
  }

  return { valid: true };
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}
