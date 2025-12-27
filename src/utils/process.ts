import { spawn, exec } from "node:child_process";
import { promisify } from "node:util";
import { platform } from "node:os";
import { taskkill } from "taskkill";

const execAsync = promisify(exec);

export interface ProcessMetrics {
  pid: number;
  memory: {
    rss: number; // Resident Set Size in bytes
    heapUsed: number;
    heapTotal: number;
    external: number;
  };
  cpu: {
    usage: number; // CPU usage percentage
    user: number; // User time
    system: number; // System time
  };
  uptime: number; // Uptime in seconds
  status: "running" | "exited" | "error";
}

export interface ProcessAnalysis {
  metrics: ProcessMetrics;
  dependencies: string[];
  issues: string[];
  suggestions: string[];
  score: number;
}

/**
 * Analyze a running process by PID
 */
export async function analyzeProcess(pid: number): Promise<ProcessAnalysis> {
  try {
    const metrics = await getProcessMetrics(pid);
    const dependencies = await getProcessDependencies(pid);
    const analysis = analyzeMetrics(metrics, dependencies);

    return {
      metrics,
      dependencies,
      issues: analysis.issues,
      suggestions: analysis.suggestions,
      score: analysis.score,
    };
  } catch (error) {
    throw new Error(
      `Failed to analyze process ${pid}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Start a process and analyze it
 */
export async function analyzeProcessCommand(
  command: string,
): Promise<ProcessAnalysis> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: ["pipe", "pipe", "pipe"],
    });

    if (!child.pid) {
      reject(new Error(`Failed to start process: ${command}`));
      return;
    }

    // Wait for process to start and stabilize
    setTimeout(async () => {
      try {
        const analysis = await analyzeProcess(child.pid!);
        child.kill(); // Clean up
        resolve(analysis);
      } catch (error) {
        child.kill();
        reject(error);
      }
    }, 3000); // Wait 3 seconds for process to stabilize
  });
}

/**
 * Get real-time metrics for a process
 */
async function getProcessMetrics(pid: number): Promise<ProcessMetrics> {
  try {
    // Check if process is still running
    // process.kill(pid, 0);
    taskkill(pid);
    // Get memory and CPU metrics using platform-specific commands
    if (platform() === "win32") {
      // Windows: use tasklist
      const { stdout: tasklistOutput } = await execAsync(
        `tasklist /FI "PID eq ${pid}" /FO CSV`,
      );
      const lines = tasklistOutput.trim().split("\n");
      if (lines.length < 2) {
        throw new Error("Process not found");
      }
      const [, , memoryStr] = lines[1]?.split(",") || [];
      const rss = memoryStr
        ? parseInt(memoryStr.replace(/"/g, "").replace(" K", "")) * 1024
        : 0; // Convert KB to bytes
      const cpu = 0; // CPU usage not easily available on Windows without additional tools
      const uptime = 0; // Uptime not easily available on Windows
      return {
        pid,
        memory: { rss, heapUsed: 0, heapTotal: 0, external: 0 },
        cpu: { usage: cpu, user: 0, system: 0 },
        uptime,
        status: "running",
      };
    } else {
      // Unix/Linux: use ps command
      const { stdout: psOutput } = await execAsync(
        `ps -p ${pid} -o pid,rss,pcpu,etime --no-headers`,
      );
      const [pidStr, rssStr, cpuStr, timeStr] = psOutput.trim().split(/\s+/);

      // Convert to numbers
      const rss = rssStr ? parseInt(rssStr) * 1024 : 0; // Convert KB to bytes
      const cpu = cpuStr ? parseFloat(cpuStr) : 0;

      // Get uptime in seconds
      const uptime = timeStr ? parseUptime(timeStr) : 0;

      // Get Node.js specific metrics if it's a Node.js process
      const nodeMetrics = await getNodeMetrics();

      return {
        pid: pidStr ? parseInt(pidStr) : pid,
        memory: {
          rss,
          heapUsed: nodeMetrics?.heapUsed ? Number(nodeMetrics.heapUsed) : 0,
          heapTotal: nodeMetrics?.heapTotal ? Number(nodeMetrics.heapTotal) : 0,
          external: nodeMetrics?.external ? Number(nodeMetrics.external) : 0,
        },
        cpu: {
          usage: cpu,
          user: 0, // Would need more complex parsing
          system: 0,
        },
        uptime,
        status: "running",
      };
    }
  } catch {
    return {
      pid,
      memory: { rss: 0, heapUsed: 0, heapTotal: 0, external: 0 },
      cpu: { usage: 0, user: 0, system: 0 },
      uptime: 0,
      status: "exited",
    };
  }
}

/**
 * Get Node.js specific metrics using process._getActiveHandles and process.memoryUsage
 */
async function getNodeMetrics(): Promise<Record<string, unknown> | null> {
  try {
    // Try to get Node.js metrics by sending a signal to the process
    // This is a simplified approach - in practice, you might need IPC
    const { stdout } = await execAsync(
      `node -e "console.log(JSON.stringify(process.memoryUsage()))"`,
    );
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}

/**
 * Get dependencies loaded by a process
 */
async function getProcessDependencies(pid: number): Promise<string[]> {
  try {
    if (platform() === "win32") {
      // Windows: use handle.exe or similar tools (not commonly available)
      return [];
    } else {
      // Unix/Linux: use lsof to get loaded modules
      const { stdout } = await execAsync(
        `lsof -p ${pid} 2>/dev/null | grep -E '\\.(node|so|dylib)$' | awk '{print $9}'`,
      );
      const modules = stdout.trim().split("\n").filter(Boolean);
      return modules;
    }
  } catch {
    return [];
  }
}

/**
 * Analyze process metrics and generate issues/suggestions
 */
function analyzeMetrics(
  metrics: ProcessMetrics,
  dependencies: string[],
): {
  issues: string[];
  suggestions: string[];
  score: number;
} {
  const issues: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  // Memory analysis
  const memoryUsageMB = metrics.memory.rss / (1024 * 1024);

  if (memoryUsageMB > 1000) {
    issues.push(`High memory usage: ${memoryUsageMB.toFixed(2)}MB`);
    suggestions.push(
      "Consider optimizing memory usage or increasing available memory",
    );
    score -= 20;
  } else if (memoryUsageMB > 500) {
    suggestions.push("Monitor memory usage for potential leaks");
    score -= 10;
  }

  // CPU analysis
  if (metrics.cpu.usage > 80) {
    issues.push(`High CPU usage: ${metrics.cpu.usage.toFixed(1)}%`);
    suggestions.push("Check for performance bottlenecks or infinite loops");
    score -= 25;
  } else if (metrics.cpu.usage > 50) {
    suggestions.push("Monitor CPU usage for optimization opportunities");
    score -= 10;
  }

  // Heap analysis (if Node.js process)
  if (metrics.memory.heapTotal > 0) {
    const heapUsagePercent =
      (metrics.memory.heapUsed / metrics.memory.heapTotal) * 100;

    if (heapUsagePercent > 90) {
      issues.push(`High heap usage: ${heapUsagePercent.toFixed(1)}%`);
      suggestions.push("Check for memory leaks in heap allocation");
      score -= 15;
    } else if (heapUsagePercent > 70) {
      suggestions.push("Consider optimizing heap usage");
      score -= 5;
    }
  }

  // Uptime analysis
  if (metrics.uptime < 60) {
    suggestions.push("Process started recently - monitor for stability");
    score -= 5;
  } else if (metrics.uptime > 86400) {
    // More than 1 day
    suggestions.push(
      "Long-running process - consider restart for memory optimization",
    );
  }

  // Dependency analysis
  if (dependencies.length === 0) {
    suggestions.push("No native dependencies detected");
  } else if (dependencies.length > 10) {
    suggestions.push("Many native dependencies loaded - verify compatibility");
  }

  return {
    issues,
    suggestions,
    score: Math.max(0, score),
  };
}

/**
 * Parse uptime string from ps command
 */
function parseUptime(timeStr: string): number {
  // Format: days-hh:mm:ss or hh:mm:ss or mm:ss
  const parts = timeStr.split("-");
  let totalSeconds = 0;

  if (parts.length === 2) {
    // days-hh:mm:ss format
    const days = parseInt(parts[0] || "0");
    const timeParts = parts[1]?.split(":") || [];
    totalSeconds =
      days * 86400 +
      parseInt(timeParts[0] || "0") * 3600 +
      parseInt(timeParts[1] || "0") * 60 +
      parseInt(timeParts[2] || "0");
  } else {
    // hh:mm:ss or mm:ss format
    const timeParts = timeStr.split(":");
    if (timeParts.length === 3) {
      totalSeconds =
        parseInt(timeParts[0] || "0") * 3600 +
        parseInt(timeParts[1] || "0") * 60 +
        parseInt(timeParts[2] || "0");
    } else if (timeParts.length === 2) {
      totalSeconds =
        parseInt(timeParts[0] || "0") * 60 + parseInt(timeParts[1] || "0");
    }
  }

  return totalSeconds;
}

/**
 * Monitor process in real-time
 */
export async function* monitorProcess(
  pid: number,
  interval: number = 1000,
): AsyncGenerator<ProcessMetrics> {
  while (true) {
    try {
      const metrics = await getProcessMetrics(pid);
      if (metrics.status === "running") {
        yield metrics;
        await new Promise(resolve => setTimeout(resolve, interval));
      } else {
        break;
      }
    } catch {
      break;
    }
  }
}
