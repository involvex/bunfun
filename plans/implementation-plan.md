# Implementation Plan for Enhanced Doctor Command

## Files to Create/Modify

### 1. New Utility Files

- `src/utils/process.ts` - Process analysis functionality
  - ProcessMetrics interface
  - analyzeProcess() function
  - analyzeProcessCommand() function
  - getProcessMetrics() function
  - getNodeMetrics() function
  - getProcessDependencies() function
  - analyzeMetrics() function
  - parseUptime() helper function
  - monitorProcess() generator function

### 2. Enhanced Doctor Command

- `src/cli/commands/doctor.ts` - Complete rewrite with new functionality
  - New CLI argument parsing
  - File analysis mode
  - Process analysis mode
  - Unified output formatting
  - File output support

### 3. CLI Integration

- `src/cli/index.ts` - Update help text and argument handling

## Implementation Steps

### Step 1: Create Process Utilities (`src/utils/process.ts`)

```typescript
// Core interfaces and types
interface ProcessMetrics { ... }
interface ProcessAnalysis { ... }

// Main analysis functions
async function analyzeProcess(pid: number): Promise<ProcessAnalysis>
async function analyzeProcessCommand(command: string): Promise<ProcessAnalysis>

// Helper functions for metrics collection
async function getProcessMetrics(pid: number): Promise<ProcessMetrics>
async function getNodeMetrics(pid: number): Promise<any>
async function getProcessDependencies(pid: number): Promise<string[]>

// Analysis and formatting
function analyzeMetrics(metrics: ProcessMetrics, dependencies: string[]): AnalysisResult
function parseUptime(timeStr: string): number
async function* monitorProcess(pid: number, interval: number): AsyncGenerator<ProcessMetrics>
```

### Step 2: Enhance Doctor Command (`src/cli/commands/doctor.ts`)

```typescript
// New interfaces
interface DoctorOptions {
  process?: string;
  file?: string;
  output?: string;
  format?: "json" | "text";
  watch?: boolean;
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
    processAnalysis?: ProcessAnalysisResult;
  };
  recommendations: string[];
  metadata: {
    nodeVersion: string;
    bunVersion: string;
    platform: string;
    architecture: string;
  };
}

// Enhanced main function
export async function runDoctor(args: string[]): Promise<void>;

// Analysis modes
async function analyzeFile(target: string): Promise<FileAnalysisResult>;
async function analyzeProcess(target: string): Promise<ProcessAnalysisResult>;

// Output formatting
function formatOutput(result: DoctorResult, format: "json" | "text"): string;
function writeReportToFile(
  result: DoctorResult,
  outputPath: string,
): Promise<void>;
```

### Step 3: Update CLI Integration (`src/cli/index.ts`)

```typescript
// Update help text to include new flags
function showHelp(): void

// Update doctor command handling
case "doctor": {
  const { runDoctor } = await import("./commands/doctor");
  await runDoctor(args.slice(1)); // Pass remaining arguments
  break;
}
```

## Key Features to Implement

### 1. Process Analysis

- Memory usage analysis (RSS, heap, external)
- CPU usage monitoring
- Process uptime tracking
- Dependency detection
- Performance bottleneck identification

### 2. File Analysis

- Enhanced package.json analysis
- TypeScript configuration validation
- Project structure assessment
- Lockfile compatibility checking
- Security vulnerability scanning

### 3. Output Formats

- JSON format for programmatic use
- Text format for console display
- File output with `--output` flag
- Real-time monitoring with `--watch` flag

### 4. Error Handling

- Graceful degradation on analysis failures
- Clear error messages with actionable guidance
- Input validation and sanitization
- Timeout handling for long-running analyses

## Testing Strategy

### Unit Tests

- Process metrics collection
- File analysis logic
- Output formatting functions
- Error handling scenarios

### Integration Tests

- CLI argument parsing
- End-to-end analysis workflows
- File I/O operations
- Process monitoring

### Performance Tests

- Large project analysis performance
- Memory usage during analysis
- Timeout handling validation

## Dependencies and Requirements

### Node.js Built-ins

- `child_process` for process management
- `fs` for file operations
- `os` for system information
- `util` for promisification

### External Dependencies

- Existing: `jiti`, `string-width`, `tuix`
- May need: `ps-node` for cross-platform process detection

### Platform Considerations

- Unix/Linux: Use `ps`, `lsof` commands
- Windows: Use `tasklist`, `wmic` commands
- Cross-platform compatibility for process analysis

## Implementation Order

1. **Create process utilities** - Core process analysis functionality
2. **Enhance doctor command** - Main CLI interface and logic
3. **Update CLI integration** - Argument parsing and help text
4. **Add comprehensive tests** - Ensure reliability and performance
5. **Documentation updates** - User guides and API documentation

This plan provides a comprehensive roadmap for implementing the enhanced doctor command with both file and process analysis capabilities.
