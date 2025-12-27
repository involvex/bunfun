import { existsSync, statSync, readdirSync } from "fs";
import { resolve, normalize, join, basename } from "path";

// Constants - moved to a configuration object for better organization
const SERVER_CONFIG = {
  DEFAULT_PORT: 3030,
  DEFAULT_HOST: "localhost",
  MAX_CACHE_AGE: 3600, // 1 hour in seconds
  MAX_REQUEST_SIZE: 10 * 1024 * 1024, // 10MB
} as const;

// MIME types configuration - expanded and organized
const MIME_TYPES = new Map<string, string>([
  // Text formats
  ["html", "text/html"],
  ["htm", "text/html"],
  ["css", "text/css"],
  ["js", "application/javascript"],
  ["mjs", "application/javascript"],
  ["json", "application/json"],
  ["txt", "text/plain"],
  ["xml", "application/xml"],
  ["md", "text/markdown"],
  ["csv", "text/csv"],

  // Image formats
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["svg", "image/svg+xml"],
  ["ico", "image/x-icon"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],

  // Fonts
  ["woff", "font/woff"],
  ["woff2", "font/woff2"],
  ["ttf", "font/ttf"],
  ["otf", "font/otf"],
  ["eot", "application/vnd.ms-fontobject"],

  // Documents
  ["pdf", "application/pdf"],
  ["doc", "application/msword"],
  [
    "docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  ["xls", "application/vnd.ms-excel"],
  ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],

  // Archives
  ["zip", "application/zip"],
  ["tar", "application/x-tar"],
  ["gz", "application/gzip"],
  ["rar", "application/x-rar-compressed"],

  // Audio/Video
  ["mp3", "audio/mpeg"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
  ["ogg", "audio/ogg"],
]);

// Enhanced error classes for better error handling
class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

class ServerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServerError";
  }
}

class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionError";
  }
}

class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError" + ConfigurationError;
  }
}

// Configuration interfaces
interface ServerOptions {
  port?: number;
  host?: string;
  directory?: string;
  help?: boolean;
  list?: boolean;
}

interface ParsedArguments {
  options: ServerOptions;
  errors: string[];
  warnings: string[];
}

// CLI configuration
interface ArgumentConfig {
  flags: string[];
  hasValue: boolean;
  validate?: (value: string) => string | number;
  normalize?: (value: string) => string;
}

// Logger for better debugging and monitoring
class Logger {
  static info(message: string): void {
    console.log(`[INFO] ${message}`);
  }

  static warn(message: string): void {
    console.warn(`[WARN] ${message}`);
  }

  static error(message: string): void {
    console.error(`[ERROR] ${message}`);
  }
}

// Path utility functions
class PathUtils {
  /**
   * Safely resolves and validates a directory path with enhanced security checks
   */
  static validateAndResolveDirectory(directory: string): string {
    if (!directory || typeof directory !== "string") {
      throw new ValidationError("Directory path must be a non-empty string");
    }

    // Security: prevent directory traversal in the input
    if (directory.includes("..") || directory.includes("~")) {
      throw new PermissionError(
        "Directory path contains invalid traversal sequences",
      );
    }

    let resolvedPath: string;
    try {
      resolvedPath = resolve(directory);
    } catch (error) {
      throw new ValidationError(
        `Failed to resolve directory path: ${error instanceof Error ? error.message : error}`,
      );
    }

    // Security: check if path is absolute and normalized
    if (resolvedPath !== normalize(resolvedPath)) {
      throw new ValidationError(
        "Directory path contains invalid characters or sequences",
      );
    }

    if (!existsSync(resolvedPath)) {
      throw new NotFoundError(`Directory does not exist: ${resolvedPath}`);
    }

    let stats: ReturnType<typeof statSync>;
    try {
      stats = statSync(resolvedPath);
    } catch (error: unknown) {
      throw new PermissionError(
        `Cannot access directory ${resolvedPath}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    if (!stats.isDirectory()) {
      throw new ValidationError(`Path is not a directory: ${resolvedPath}`);
    }

    // Security: check directory permissions
    try {
      // This will throw if we don't have read permissions
      readdirSync(resolvedPath);
    } catch (error) {
      console.log("error:", error);
      throw new PermissionError(
        `No read permissions for directory ${resolvedPath}`,
      );
    }

    return resolvedPath;
  }

  /**
   * Validates and normalizes a file path within the served directory with enhanced security
   */
  static validateFilePath(
    requestedPath: string,
    baseDirectory: string,
  ): string {
    if (!requestedPath || typeof requestedPath !== "string") {
      throw new ValidationError("Requested path must be a non-empty string");
    }

    // Security: prevent path traversal attacks
    if (requestedPath.includes("..") || requestedPath.includes("~")) {
      throw new PermissionError("Path contains invalid traversal sequences");
    }

    // Security: prevent null bytes and other dangerous characters
    if (requestedPath.includes("\0")) {
      throw new PermissionError("Path contains invalid characters");
    }

    const normalizedPath = normalize(requestedPath);

    // Security: prevent directory traversal via absolute paths
    if (normalizedPath.startsWith("/") || normalizedPath.startsWith("\\")) {
      throw new PermissionError("Absolute paths are not allowed");
    }

    let fullPath: string;
    try {
      fullPath = resolve(baseDirectory, normalizedPath);
    } catch (error: unknown) {
      throw new ServerError(
        `Failed to resolve path: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    // Security: ensure path is within the base directory (cross-platform safe)
    const normalizedBase = normalize(baseDirectory);
    const normalizedFull = normalize(fullPath);

    if (!normalizedFull.startsWith(normalizedBase)) {
      throw new PermissionError("Access denied: path outside served directory");
    }

    // Security: prevent accessing sensitive files
    const sensitiveFiles = [
      ".env",
      ".git",
      ".htaccess",
      "web.config",
      "package.json",
      "package-lock.json",
    ];
    const filename = basename(fullPath).toLowerCase();
    if (sensitiveFiles.some(sensitive => filename.includes(sensitive))) {
      throw new PermissionError(`Access to ${filename} is restricted`);
    }

    return fullPath;
  }
}

// Validation utilities
class Validator {
  /**
   * Validates port number with comprehensive checks
   */
  static validatePort(port: string | number): number {
    // Handle null/undefined cases
    if (port == null) {
      throw new ValidationError("Port cannot be null or undefined");
    }

    const portNum = typeof port === "string" ? parseInt(port.trim(), 10) : port;

    if (isNaN(portNum)) {
      throw new ValidationError(`Invalid port number: "${port}"`);
    }

    if (!Number.isInteger(portNum)) {
      throw new ValidationError(`Port must be an integer, got: ${portNum}`);
    }

    if (portNum < 1 || portNum > 65535) {
      throw new ValidationError(
        `Port must be between 1 and 65535, got: ${portNum}`,
      );
    }

    // Security check for privileged ports
    if (portNum < 1024) {
      if (process.getuid && process.getuid() === 0) {
        Logger.warn(
          `Using privileged port ${portNum} - running as root is not recommended for security reasons`,
        );
      } else {
        Logger.warn(
          `Port ${portNum} is a privileged port and may require elevated permissions`,
        );
      }
    }

    // Check for commonly problematic ports
    const problematicPorts = [80, 443, 22, 21, 25];
    if (problematicPorts.includes(portNum)) {
      Logger.warn(
        `Port ${portNum} is commonly used by system services - conflicts may occur`,
      );
    }

    return portNum;
  }

  /**
   * Validates host address with comprehensive checks
   */
  static validateHost(host: string): string {
    if (host == null) {
      throw new ValidationError("Host cannot be null or undefined");
    }

    const trimmedHost = host.trim();

    if (!trimmedHost) {
      throw new ValidationError("Host cannot be empty");
    }

    // Validate maximum length
    if (trimmedHost.length > 253) {
      throw new ValidationError(
        "Host name exceeds maximum length of 253 characters",
      );
    }

    // Basic validation for common host formats
    const hostRegex = /^[a-zA-Z0-9.-]+$/;
    if (!hostRegex.test(trimmedHost)) {
      Logger.warn(`Host "${trimmedHost}" contains unusual characters`);
    }

    // Check for localhost variations
    if (
      trimmedHost === "localhost" ||
      trimmedHost === "127.0.0.1" ||
      trimmedHost === "::1"
    ) {
      Logger.info(
        `Using localhost address - server will only be accessible locally`,
      );
    }

    // Check for wildcard addresses
    if (trimmedHost === "0.0.0.0" || trimmedHost === "::") {
      Logger.warn(
        `Using wildcard address - server will be accessible on all network interfaces`,
      );
    }

    return trimmedHost;
  }
}

// Middleware type definition
interface Middleware {
  (req: Request, next: () => Promise<Response>): Promise<Response>;
}

// File server with caching and optimizations
class FileServer {
  private directory: string;
  private mimeTypeCache: Map<string, string>;
  private fileStatsCache: Map<string, { size: number; mtime: Date }>;
  private cacheTTL: number;
  private requestCount: number;
  private lastRequestTime: number;
  private maxRequestSize: number;
  private middlewares: Middleware[];

  constructor(directory: string) {
    this.directory = directory;
    this.mimeTypeCache = new Map();
    this.fileStatsCache = new Map();
    this.cacheTTL = SERVER_CONFIG.MAX_CACHE_AGE * 1000; // Convert to milliseconds
    this.requestCount = 0;
    this.lastRequestTime = Date.now();
    this.maxRequestSize = SERVER_CONFIG.MAX_REQUEST_SIZE;
    this.middlewares = [];

    // Add default middlewares
    this.use(this.logRequestMiddleware.bind(this));
    this.use(this.securityHeadersMiddleware.bind(this));
  }

  /**
   * Add middleware to the request processing pipeline
   */
  use(middleware: Middleware): void {
    this.middlewares.push(middleware);
  }

  /**
   * Log request middleware
   */
  private async logRequestMiddleware(
    req: Request,
    next: () => Promise<Response>,
  ): Promise<Response> {
    const startTime = Date.now();
    const response = await next();
    const duration = Date.now() - startTime;

    Logger.info(
      `Request completed in ${duration}ms - Status: ${response.status}`,
    );

    return response;
  }

  /**
   * Security headers middleware
   */
  private async securityHeadersMiddleware(
    req: Request,
    next: () => Promise<Response>,
  ): Promise<Response> {
    const response = await next();

    // Add security headers if not already present
    if (!response.headers.has("X-Content-Type-Options")) {
      response.headers.set("X-Content-Type-Options", "nosniff");
    }
    if (!response.headers.has("X-Frame-Options")) {
      response.headers.set("X-Frame-Options", "DENY");
    }
    if (!response.headers.has("X-XSS-Protection")) {
      response.headers.set("X-XSS-Protection", "1; mode=block");
    }
    if (!response.headers.has("Referrer-Policy")) {
      response.headers.set(
        "Referrer-Policy",
        "strict-origin-when-cross-origin",
      );
    }

    return response;
  }

  /**
   * Validates incoming request for security and rate limiting
   */
  private validateRequest(req: Request): void {
    this.requestCount++;

    // Basic rate limiting - 100 requests per second
    const now = Date.now();
    if (now - this.lastRequestTime > 1000) {
      this.requestCount = 1;
      this.lastRequestTime = now;
    } else if (this.requestCount > 100) {
      throw new ServerError("Too many requests - please try again later");
    }

    // Validate request method
    if (req.method !== "GET" && req.method !== "HEAD") {
      throw new ServerError(`Method ${req.method} not allowed`);
    }

    // Validate URL length to prevent DoS
    if (req.url && req.url.length > 2048) {
      throw new ValidationError("URL too long");
    }
  }

  /**
   * Clears cached data for a specific file or all files
   */
  clearCache(filePath?: string): void {
    if (filePath) {
      this.mimeTypeCache.delete(filePath);
      this.fileStatsCache.delete(filePath);
    } else {
      this.mimeTypeCache.clear();
      this.fileStatsCache.clear();
    }
  }

  /**
   * Gets MIME type for a file with caching
   */
  private getContentType(filePath: string): string {
    // Use cached MIME type if available
    if (this.mimeTypeCache.has(filePath)) {
      return this.mimeTypeCache.get(filePath)!;
    }

    const extension = basename(filePath).toLowerCase().split(".").pop();
    const contentType = extension
      ? MIME_TYPES.get(extension) || "application/octet-stream"
      : "application/octet-stream";

    // Cache the result
    this.mimeTypeCache.set(filePath, contentType);

    return contentType;
  }

  /**
   * Gets appropriate cache control header based on file type
   */
  private getCacheControlHeader(filePath: string): string {
    const extension = basename(filePath).toLowerCase().split(".").pop() || "";

    // Aggressive caching for static assets
    const cacheableExtensions = [
      "html",
      "htm",
      "css",
      "js",
      "mjs",
      "json",
      "png",
      "jpg",
      "jpeg",
      "gif",
      "svg",
      "ico",
      "woff",
      "woff2",
      "ttf",
      "otf",
      "eot",
    ];

    if (cacheableExtensions.includes(extension)) {
      return "public, max-age=31536000, immutable"; // 1 year for static assets
    }

    // No caching for dynamic content
    return "no-store, no-cache, must-revalidate, proxy-revalidate";
  }

  /**
   * Handles HTTP requests with improved error handling and caching
   */
  async handleRequest(
    req: Request,
    enableDirectoryListing: boolean = false,
  ): Promise<Response> {
    // Validate request first
    this.validateRequest(req);

    // Apply middleware pipeline
    const middlewareContext = {
      req,
      enableDirectoryListing,
      requestId: Math.random().toString(36).substring(7),
    };

    // Execute middleware chain
    const executeMiddlewares = async (index: number = 0): Promise<Response> => {
      if (index < this.middlewares.length) {
        return this.middlewares[index]!(req, () =>
          executeMiddlewares(index + 1),
        );
      }

      // Final handler after all middleware
      return this.handleRequestCore(middlewareContext);
    };

    return executeMiddlewares();
  }

  /**
   * Core request handler after middleware processing
   */
  private async handleRequestCore(context: {
    req: Request;
    enableDirectoryListing: boolean;
    requestId: string;
  }): Promise<Response> {
    try {
      const { req, enableDirectoryListing, requestId } = context;
      const url = new URL(req.url);

      Logger.info(`[${requestId}] ${req.method} ${url.pathname}`);

      // Handle root path
      const filePath = url.pathname === "/" ? "." : url.pathname.substring(1);

      // Security: validate path
      const fullPath = PathUtils.validateFilePath(filePath, this.directory);

      // Check if file exists
      if (!existsSync(fullPath)) {
        Logger.warn(`[${requestId}] File not found: ${fullPath}`);
        return new Response(
          this.createErrorPage(
            404,
            "File Not Found",
            `The requested file "${filePath}" was not found.`,
          ),
          {
            status: 404,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          },
        );
      }

      // Check if it's a directory
      const stats = statSync(fullPath);
      if (stats.isDirectory()) {
        // Look for index.html in directory
        const indexPath = join(fullPath, "index.html");
        if (existsSync(indexPath)) {
          return this.serveFile(indexPath, requestId);
        } else if (enableDirectoryListing) {
          // Generate directory listing - show folder contents
          return this.serveDirectoryListing(fullPath, requestId);
        } else {
          return new Response(
            this.createErrorPage(
              403,
              "Directory Listing Disabled",
              "Directory listing is not enabled. Enable with -l flag or add index.html file.",
            ),
            {
              status: 403,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            },
          );
        }
      }

      return this.serveFile(fullPath, requestId);
    } catch (error) {
      Logger.error(
        `Request handling error: ${error instanceof Error ? error.message : error}`,
      );

      if (error instanceof ServerError) {
        return new Response(
          this.createErrorPage(403, "Access Denied", error.message),
          {
            status: 403,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          },
        );
      }

      return new Response(
        this.createErrorPage(
          500,
          "Internal Server Error",
          "An unexpected error occurred.",
        ),
        {
          status: 500,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        },
      );
    }
  }

  /**
   * Serves a file with proper headers and caching
   */
  private async serveFile(
    filePath: string,
    requestId: string,
  ): Promise<Response> {
    try {
      // Use cached file stats if available and not expired
      const cachedStats = this.fileStatsCache.get(filePath);
      let stats: ReturnType<typeof statSync>;

      if (
        cachedStats &&
        Date.now() - cachedStats.mtime.getTime() < this.cacheTTL
      ) {
        stats = statSync(filePath); // Still need to verify file hasn't changed
        if (
          stats.size === cachedStats.size &&
          stats.mtime.getTime() === cachedStats.mtime.getTime()
        ) {
          // Cache is still valid
          stats = {
            ...stats,
            size: cachedStats.size,
            mtime: cachedStats.mtime,
          };
        }
      } else {
        // Get fresh stats
        stats = statSync(filePath);
        // Cache the stats
        this.fileStatsCache.set(filePath, {
          size: stats.size,
          mtime: stats.mtime,
        });
      }

      const contentType = this.getContentType(filePath);

      // Create caching headers with cache control
      const etag = `"${stats.size}-${stats.mtime.getTime()}"`;
      const lastModified = stats.mtime.toUTCString();
      const cacheControl = this.getCacheControlHeader(filePath);

      // Performance: Use Bun.file for efficient file serving
      return new Response(Bun.file(filePath), {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": cacheControl,
          ETag: etag,
          "Last-Modified": lastModified,
          "X-Request-ID": requestId,
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Content-Length": stats.size.toString(),
        },
      });
    } catch (error) {
      Logger.error(
        `[${requestId}] Error serving file: ${error instanceof Error ? error.message : error}`,
      );
      throw error;
    }
  }

  /**
   * Creates an HTML error page
   */
  private createErrorPage(
    status: number,
    title: string,
    message: string,
  ): string {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${status} - ${title}</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            text-align: center;
            padding: 50px;
            background: #f5f5f5;
        }
        .error-container {
            background: white;
            padding: 40px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            max-width: 500px;
            margin: 0 auto;
        }
        .error-code {
            font-size: 72px;
            font-weight: bold;
            color: #e74c3c;
            margin-bottom: 10px;
        }
        .error-title {
            font-size: 24px;
            color: #2c3e50;
            margin-bottom: 15px;
        }
        .error-message {
            color: #7f8c8d;
            line-height: 1.6;
        }
    </style>
</head>
<body>
    <div class="error-container">
        <div class="error-code">${status}</div>
        <h1 class="error-title">${title}</h1>
        <p class="error-message">${message}</p>
    </div>
</body>
</html>`;
  }

  /**
   * Generates an HTML directory listing
   */
  private serveDirectoryListing(
    directoryPath: string,
    requestId: string,
  ): Response {
    try {
      const files = readdirSync(directoryPath);
      const fileList = files
        .map((file: string) => {
          const fullPath = join(directoryPath, file);
          const stats = statSync(fullPath);
          const isDir = stats.isDirectory();
          const size = isDir ? "" : this.formatFileSize(stats.size);
          const modified = stats.mtime.toLocaleString();
          const fileType = isDir ? "📁" : this.getFileTypeIcon(file);

          return {
            name: file,
            isDir,
            size,
            modified,
            fileType,
          };
        })
        .sort(
          (
            a: { name: string; isDir: boolean },
            b: { name: string; isDir: boolean },
          ) => {
            if (a.isDir && !b.isDir) return -1; // Directories first
            if (!a.isDir && b.isDir) return 1;
            return a.name.localeCompare(b.name); // Alphabetical sort
          },
        );

      const html = this.generateDirectoryListingHTML(directoryPath, fileList);

      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Request-ID": requestId,
        },
      });
    } catch (error) {
      Logger.error(
        `[${requestId}] Error generating directory listing: ${error instanceof Error ? error.message : error}`,
      );
      return new Response(
        this.createErrorPage(
          500,
          "Directory Listing Error",
          "Failed to generate directory listing.",
        ),
        {
          status: 500,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        },
      );
    }
  }

  /**
   * Formats file size for display
   */
  private formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024)
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  /**
   * Gets file type icon for display
   */
  private getFileTypeIcon(filename: string): string {
    const ext = filename.toLowerCase().split(".").pop();
    const fileIcons: Record<string, string> = {
      html: "📄",
      htm: "📄",
      css: "🎨",
      js: "📦",
      mjs: "📦",
      json: "📊",
      png: "🖼️",
      jpg: "🖼️",
      jpeg: "🖼️",
      gif: "🖼️",
      svg: "🖼️",
      txt: "📝",
      pdf: "📕",
      zip: "🗄️",
      tar: "🗄️",
      gz: "🗄️",
    };
    return fileIcons[ext || ""] || "📁";
  }

  /**
   * Generates HTML for directory listing
   */
  private generateDirectoryListingHTML(
    directoryPath: string,
    files: Array<{
      name: string;
      isDir: boolean;
      size: string;
      modified: string;
      fileType: string;
    }>,
  ): string {
    const relativePath = directoryPath
      .replace(this.directory, "")
      .replace(/^\\?/, "");
    const parentPath = relativePath ? `../` : "./";

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Directory Listing: ${relativePath || "/"}</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 20px;
            background: #f5f5f5;
            color: #333;
        }
        .container {
            max-width: 1200px;
            margin: 0 auto;
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        .header {
            background: #2c3e50;
            color: white;
            padding: 20px;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .header h1 {
            margin: 0;
            font-size: 24px;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .header .path {
            font-size: 14px;
            opacity: 0.8;
        }
        .controls {
            display: flex;
            gap: 10px;
        }
        .controls button {
            background: #3498db;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
        }
        .controls button:hover {
            background: #2980b9;
        }
        .table-container {
            overflow-x: auto;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        th, td {
            padding: 12px 15px;
            text-align: left;
            border-bottom: 1px solid #ddd;
        }
        th {
            background: #f2f2f2;
            font-weight: 600;
            color: #2c3e50;
            position: sticky;
            top: 0;
        }
        tr:hover {
            background: #f9f9f9;
        }
        .file-icon {
            width: 24px;
            text-align: center;
        }
        .file-name {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .file-name a {
            color: #3498db;
            text-decoration: none;
            flex-grow: 1;
        }
        .file-name a:hover {
            text-decoration: underline;
        }
        .file-name a.dir {
            color: #2c3e50;
            font-weight: 600;
        }
        .file-size, .file-modified {
            color: #7f8c8d;
            font-size: 14px;
        }
        .footer {
            padding: 15px;
            text-align: center;
            color: #7f8c8d;
            font-size: 12px;
            border-top: 1px solid #ddd;
        }
        @media (max-width: 768px) {
            .file-size, .file-modified {
                display: none;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>
                <span>📁</span>
                <span>Directory Listing</span>
            </h1>
            <div class="header path">${relativePath || "/"}</div>
        </div>
        <div class="table-container">
            <table>
                <thead>
                    <tr>
                        <th class="file-icon"></th>
                        <th>Name</th>
                        <th class="file-size">Size</th>
                        <th class="file-modified">Modified</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="file-icon">📁</td>
                        <td class="file-name">
                            <a href="${parentPath}" class="dir">../ (Parent Directory)</a>
                        </td>
                        <td class="file-size"></td>
                        <td class="file-modified"></td>
                    </tr>
                    ${files
                      .map(
                        file => `
                        <tr>
                            <td class="file-icon">${file.fileType}</td>
                            <td class="file-name">
                                <a href="${file.isDir ? file.name + "/" : file.name}" class="${file.isDir ? "dir" : ""}">${file.name}${file.isDir ? "/" : ""}</a>
                            </td>
                            <td class="file-size">${file.size}</td>
                            <td class="file-modified">${file.modified}</td>
                        </tr>
                    `,
                      )
                      .join("")}
                </tbody>
            </table>
        </div>
        <div class="footer">
            Bunfun Static File Server | Directory Listing
        </div>
    </div>
</body>
</html>`;
  }
}

// Argument parser with better structure
class ArgumentParser {
  private static readonly ARGUMENT_CONFIGS: Record<string, ArgumentConfig> = {
    port: {
      flags: ["--port", "-p"],
      hasValue: true,
      validate: value => Validator.validatePort(value),
    },
    host: {
      flags: ["--host", "-h"],
      hasValue: true,
      validate: value => Validator.validateHost(value),
    },
    directory: {
      flags: ["--folder", "--dir", "-d"],
      hasValue: true,
      normalize: value => PathUtils.validateAndResolveDirectory(value),
    },
    list: {
      flags: ["--list", "-l"],
      hasValue: false,
    },
    help: {
      flags: ["--help", "help"],
      hasValue: false,
    },
  };

  /**
   * Parses command line arguments with comprehensive validation
   */
  static parse(args: string[]): ParsedArguments {
    const result: ParsedArguments = {
      options: {},
      errors: [],
      warnings: [],
    };

    const processedFlags = new Set<string>();
    const processedArgs = new Set<number>();

    for (let i = 0; i < args.length; i++) {
      if (processedArgs.has(i)) {
        continue;
      }

      const arg = args[i];
      if (!arg) continue;

      // Check if it's a flag
      const config = this.findArgumentConfig(arg);
      if (!config) {
        // Handle positional arguments
        if (!arg.startsWith("-")) {
          this.handlePositionalArgument(result, arg, i, processedArgs);
        } else {
          result.errors.push(`Unknown flag: ${arg}`);
        }
        continue;
      }

      if (processedFlags.has(arg)) {
        result.warnings.push(`Duplicate flag: ${arg}`);
        continue;
      }

      processedFlags.add(arg);

      if (config.hasValue) {
        const value = args[i + 1];
        if (!value || value.startsWith("-")) {
          result.errors.push(`Flag "${arg}" requires a value`);
          continue;
        }

        try {
          const processedValue = config.validate
            ? (config.validate(value) as string | number)
            : config.normalize
              ? config.normalize(value)
              : value;
          const flagName = config.flags[0]!; // flags array is guaranteed to have elements
          const key = flagName.replace(/^--?/, "") as keyof ServerOptions;
          (result.options as Record<string, unknown>)[key] = processedValue;
          processedArgs.add(i + 1);
        } catch (error) {
          result.errors.push(
            `Invalid value for ${arg}: ${error instanceof Error ? error.message : error}`,
          );
        }
      } else {
        // For boolean flags without values, set the corresponding option to true
        const flagName = config.flags[0]!; // flags array is guaranteed to have elements
        const key = flagName.replace(/^--?/, "") as keyof ServerOptions;
        (result.options as Record<string, unknown>)[key] = true;
      }
    }

    return result;
  }

  private static findArgumentConfig(arg: string): ArgumentConfig | null {
    for (const config of Object.values(this.ARGUMENT_CONFIGS)) {
      if (config.flags.includes(arg)) {
        return config;
      }
    }
    return null;
  }

  private static handlePositionalArgument(
    result: ParsedArguments,
    arg: string,
    index: number,
    processedArgs: Set<number>,
  ): void {
    // If no directory has been set, treat as directory
    if (!result.options.directory) {
      try {
        result.options.directory = PathUtils.validateAndResolveDirectory(arg);
      } catch (error) {
        result.warnings.push(
          `Positional argument "${arg}" is not a valid directory: ${
            error instanceof Error ? error.message : error
          }`,
        );
        // Don't set directory if invalid
      }
    } else {
      result.warnings.push(`Ignoring extra positional argument: ${arg}`);
    }
    processedArgs.add(index);
  }
}

// Server factory
class ServerFactory {
  static create(
    options: Required<ServerOptions>,
  ): ReturnType<typeof Bun.serve> {
    const fileServer = new FileServer(options.directory);

    return Bun.serve({
      port: options.port,
      hostname: options.host,
      fetch: (req: Request) => fileServer.handleRequest(req, options.list),
      error: error => {
        Logger.error(`Server error: ${error}`);
        return new Response("Internal Server Error", { status: 500 });
      },
    });
  }
}

// Configuration manager
class ConfigManager {
  static applyDefaults(
    options: ServerOptions,
    defaultPort?: number,
  ): Required<ServerOptions> {
    return {
      port: options.port ?? defaultPort ?? SERVER_CONFIG.DEFAULT_PORT,
      host: options.host ?? SERVER_CONFIG.DEFAULT_HOST,
      directory: options.directory ?? process.cwd(),
      help: options.help ?? false,
      list: options.list ?? false,
    };
  }

  static validateConfig(options: Required<ServerOptions>): void {
    // Additional validation if needed
    if (options.port < 1 || options.port > 65535) {
      throw new ConfigurationError(
        `Invalid port configuration: ${options.port}`,
      );
    }

    if (!options.host || typeof options.host !== "string") {
      throw new ConfigurationError("Invalid host configuration");
    }

    if (!options.directory || typeof options.directory !== "string") {
      throw new ConfigurationError("Invalid directory configuration");
    }
  }
}

// Help formatter
class HelpFormatter {
  static display(): void {
    console.log(`
Bunfun Static File Server

Usage: bunfun serve [directory] [options]

Arguments:
  [directory]              Directory to serve (default: current directory)

Options:
  -p, --port <port>        Port to listen on (default: ${SERVER_CONFIG.DEFAULT_PORT})
  -h, --host <host>        Host to listen on (default: ${SERVER_CONFIG.DEFAULT_HOST})
  -d, --dir <path>         Directory to serve (default: current directory)
  -l, --list               Enable directory listing (default: disabled)
  --help                   Display this help message

Examples:
  bunfun serve                    # Serve current directory on port ${SERVER_CONFIG.DEFAULT_PORT}
  bunfun serve ./public           # Serve ./public directory
  bunfun serve -p 8080            # Serve on port 8080
  bunfun serve -h 0.0.0.0 -p 3000 # Serve on all interfaces, port 3000
  bunfun serve -l                  # Enable directory listing
  bunfun serve -l ./public        # Serve ./public with directory listing

Directory Serving Behavior:
  - If index.html exists in directory: serves index.html
  - If directory listing enabled (-l): shows folder contents
  - Otherwise: returns 403 Forbidden (enable listing with -l flag)

Security Notes:
  - Only files within the specified directory are accessible
  - Directory listing is disabled by default (use -l to enable)
  - Path traversal attacks are prevented

For more information, visit: https://github.com/your-repo/bunfun
`);
  }
}

// Main serve function
export async function runServe(
  defaultPort: number = SERVER_CONFIG.DEFAULT_PORT,
  args: string[] = [],
): Promise<void> {
  try {
    Logger.info("Starting Bunfun static file server...");

    // Parse arguments
    const parsedArgs = ArgumentParser.parse(args);

    // Handle parsing errors
    if (parsedArgs.errors.length > 0) {
      Logger.error("Argument parsing errors:");
      parsedArgs.errors.forEach(error => Logger.error(`  - ${error}`));
      console.log("\nUse --help for usage information.");
      process.exit(1);
    }

    // Display warnings if any
    if (parsedArgs.warnings.length > 0) {
      Logger.warn("Argument parsing warnings:");
      parsedArgs.warnings.forEach(warning => Logger.warn(`  - ${warning}`));
    }

    // Apply defaults and validate configuration
    const options = ConfigManager.applyDefaults(
      parsedArgs.options,
      defaultPort,
    );

    // Show help if requested
    if (options.help) {
      HelpFormatter.display();
      process.exit(0);
    }

    // Validate final configuration
    ConfigManager.validateConfig(options);

    // Display server information
    Logger.info(`Serving directory: ${options.directory}`);
    Logger.info(`Server URL: http://${options.host}:${options.port}/`);
    Logger.info(`Listening on port: ${options.port} (host: ${options.host})`);

    // Handle graceful shutdown
    const shutdownHandler = (signal: string) => {
      Logger.info(`Received ${signal}, shutting down gracefully...`);
      process.exit(0);
    };

    process.on("SIGINT", shutdownHandler);
    process.on("SIGTERM", shutdownHandler);

    // Start the server
    ServerFactory.create(options);

    Logger.info("Server started successfully! Press Ctrl+C to stop.");

    // Keep the process running
    await new Promise<void>(() => {
      // This promise never resolves until the process is terminated
    });
  } catch (error) {
    Logger.error(
      `Failed to start server: ${error instanceof Error ? error.message : error}`,
    );

    if (error instanceof ValidationError) {
      Logger.error("Configuration error. Use --help for usage information.");
    }

    process.exit(1);
  }
}
