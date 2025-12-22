# Doctor Command Enhancement Design

## Overview

Enhance the `bunfun doctor` command to support both file analysis and process analysis with unified output format.

## Command Interface

### Basic Usage

```bash
bunfun doctor                    # Analyze current project
bunfun doctor --process "bun run dev"  # Analyze running process
bunfun doctor --file package.json      # Analyze specific file
bunfun doctor --output report.json     # Save analysis to file
```

### Flags

- `--process <command>`: Analyze a running process or start one for analysis
- `--file <path>`: Analyze specific file (package.json, tsconfig.json, etc.)
- `--output <path>`: Save analysis report to file (JSON format)
- `--format <json|text>`: Output format (default: text for console, json for file)
- `--watch`: Monitor process in real-time (for process analysis)

## Analysis Modes

### 1. File Analysis Mode

Analyzes project files and structure:

- **Package.json Analysis**: Dependencies, scripts, configuration
- **TypeScript Configuration**: tsconfig.json validation
- **Project Structure**: Essential files, configuration files
- **Lockfile Analysis**: Bun compatibility of lockfiles

### 2. Process Analysis Mode

Analyzes running Node.js/Bun processes:

- **Memory Analysis**: Heap usage, memory leaks, garbage collection
- **CPU Analysis**: CPU usage patterns, performance bottlenecks
- **Dependency Analysis**: Runtime dependencies, module loading
- **Performance Metrics**: Event loop lag, I/O operations

## Unified Output Format

### JSON Schema

```json
{
  "timestamp": "2025-12-22T18:30:00Z",
  "mode": "file" | "process",
  "target": "package.json" | "bun run dev",
  "summary": {
    "score": 85,
    "status": "healthy" | "warning" | "critical",
    "totalIssues": 3,
    "totalSuggestions": 2
  },
  "analysis": {
    "fileAnalysis": {
      "packageJson": {
        "issues": [],
        "suggestions": [],
        "score": 90
      },
      "dependencies": {
        "issues": [],
        "suggestions": [],
        "score": 80
      }
    },
    "processAnalysis": {
      "memory": {
        "heapUsed": "150MB",
        "heapTotal": "200MB",
        "external": "50MB",
        "issues": [],
        "suggestions": [],
        "score": 75
      },
      "cpu": {
        "usage": "45%",
        "issues": [],
        "suggestions": [],
        "score": 90
      }
    }
  },
  "recommendations": [
    "Consider upgrading TypeScript to latest version",
    "Remove unused dependencies to reduce bundle size"
  ],
  "metadata": {
    "nodeVersion": "v20.12.0",
    "bunVersion": "1.1.30",
    "platform": "darwin",
    "architecture": "x64"
  }
}
```

### Text Output Format

```text
🩺 bunfun doctor - Project Health Analysis
==========================================

Target: package.json
Mode: File Analysis
Timestamp: 2025-12-22 18:30:00

📊 Overall Score: 85/100 (Healthy)

📋 File Analysis:
  • Package.json: 90/100 ✅
    - ES modules configured
    - Modern scripts detected
    - No critical issues

  • Dependencies: 80/100 ⚠️
    - Found 2 outdated packages
    - 1 unused dependency detected

💡 Recommendations:
  1. Update react from 18.2.0 to 18.3.0
  2. Remove unused dependency: lodash

🔧 Run `bunfun convert` to fix issues automatically!
```

## Implementation Architecture

### Core Components

1. **Analysis Engine**
   - `FileAnalyzer`: Handles file-based analysis
   - `ProcessAnalyzer`: Handles process-based analysis
   - `ReportGenerator`: Creates unified output

2. **Data Collectors**
   - `PackageManagerCollector`: npm/pnpm/yarn/bun package analysis
   - `ProcessMetricsCollector`: Memory, CPU, performance metrics
   - `ConfigurationCollector`: Project configuration analysis

3. **Output Formatters**
   - `TextFormatter`: Console-friendly text output
   - `JsonFormatter`: Structured JSON output
   - `HtmlFormatter`: Web-based report (future enhancement)

### Error Handling Strategy

- Graceful degradation when analysis fails
- Clear error messages with actionable guidance
- Fallback to partial analysis when possible
- Validation of input parameters

### Performance Considerations

- Lazy loading of analysis modules
- Caching of expensive operations (dependency resolution)
- Streaming output for large files/processes
- Timeout handling for long-running analyses

## Integration Points

### CLI Integration

- Update `src/cli/index.ts` to handle new flags
- Add argument validation and parsing
- Maintain backward compatibility

### Utility Integration

- Extend existing `src/utils/pkg.ts` for enhanced package analysis
- Create new `src/utils/process.ts` for process analysis
- Leverage existing `src/utils/fs.ts` for file operations

### Testing Strategy

- Unit tests for individual analyzers
- Integration tests for CLI interface
- Mock data for process analysis testing
- Performance benchmarks for large projects

## Future Enhancements

1. **Real-time Monitoring**
   - `--watch` flag for continuous monitoring
   - Live dashboard for process metrics
   - Alert system for threshold breaches

2. **Advanced Analysis**
   - Security vulnerability scanning
   - Bundle size analysis
   - Performance profiling integration

3. **Export Formats**
   - HTML reports with interactive charts
   - PDF export for documentation
   - Integration with CI/CD pipelines
