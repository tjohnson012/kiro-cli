import fs from 'fs/promises';
import path from 'path';
import { existsSync } from 'fs';
import { glob } from 'glob';
import chalk from 'chalk';

export class ProjectContext {
  constructor(workingDir) {
    this.workingDir = workingDir;
    this.root = null;
    this.type = null;
    this.config = null;
    this.kiroDir = null;
    this.fileStructure = null;
    this.initialize();
  }

  async initialize() {
    this.root = await this.findProjectRoot(this.workingDir);
    this.kiroDir = path.join(this.root, '.kiro');
    await this.loadConfig();
    await this.detectProjectType();
  }

  async findProjectRoot(startDir) {
    const indicators = [
      '.git',
      '.kiro',
      'package.json',
      'pom.xml',
      'Cargo.toml',
      'go.mod',
      'requirements.txt',
      'Gemfile',
      'composer.json'
    ];

    let currentDir = startDir;
    let previousDir = null;

    while (currentDir !== previousDir) {
      for (const indicator of indicators) {
        const indicatorPath = path.join(currentDir, indicator);
        if (existsSync(indicatorPath)) {
          return currentDir;
        }
      }
      previousDir = currentDir;
      currentDir = path.dirname(currentDir);
    }

    // If no project root found, use current directory
    return startDir;
  }

  async detectProjectType() {
    const typeIndicators = {
      'node': ['package.json', 'node_modules'],
      'python': ['requirements.txt', 'setup.py', 'pyproject.toml', 'Pipfile'],
      'java': ['pom.xml', 'build.gradle', 'build.gradle.kts'],
      'rust': ['Cargo.toml'],
      'go': ['go.mod'],
      'ruby': ['Gemfile'],
      'php': ['composer.json'],
      'dotnet': ['*.csproj', '*.sln'],
      'react': ['package.json'], // Will check for react in dependencies
      'vue': ['package.json'], // Will check for vue in dependencies
      'angular': ['angular.json'],
      'nextjs': ['next.config.js', 'next.config.mjs'],
    };

    for (const [type, indicators] of Object.entries(typeIndicators)) {
      for (const indicator of indicators) {
        const indicatorPath = path.join(this.root, indicator);
        
        if (indicator.includes('*')) {
          const files = await glob(indicatorPath);
          if (files.length > 0) {
            this.type = type;
            return type;
          }
        } else if (existsSync(indicatorPath)) {
          // Special handling for Node.js frameworks
          if (type === 'node' && existsSync(path.join(this.root, 'package.json'))) {
            const packageJson = JSON.parse(
              await fs.readFile(path.join(this.root, 'package.json'), 'utf-8')
            );
            
            const deps = {
              ...packageJson.dependencies,
              ...packageJson.devDependencies
            };
            
            if (deps.react) this.type = 'react';
            else if (deps.vue) this.type = 'vue';
            else if (deps.next) this.type = 'nextjs';
            else this.type = 'node';
            
            return this.type;
          }
          
          this.type = type;
          return type;
        }
      }
    }

    this.type = 'generic';
    return 'generic';
  }

  async analyzeProject() {
    const projectInfo = {
      name: path.basename(this.root),
      root: this.root,
      type: this.type || await this.detectProjectType(),
      structure: await this.analyzeStructure(),
      dependencies: await this.analyzeDependencies(),
      gitInfo: await this.getGitInfo()
    };

    return projectInfo;
  }

  async analyzeStructure() {
    const structure = {
      directories: [],
      files: [],
      totalFiles: 0,
      totalSize: 0,
      languages: new Set()
    };

    try {
      const items = await fs.readdir(this.root, { withFileTypes: true });
      
      for (const item of items) {
        if (item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules') {
          structure.directories.push(item.name);
        } else if (item.isFile()) {
          structure.files.push(item.name);
          
          // Detect language by extension
          const ext = path.extname(item.name).toLowerCase();
          const langMap = {
            '.js': 'JavaScript',
            '.jsx': 'React',
            '.ts': 'TypeScript',
            '.tsx': 'TypeScript React',
            '.py': 'Python',
            '.java': 'Java',
            '.rs': 'Rust',
            '.go': 'Go',
            '.rb': 'Ruby',
            '.php': 'PHP',
            '.cs': 'C#',
            '.cpp': 'C++',
            '.c': 'C',
            '.swift': 'Swift',
            '.kt': 'Kotlin'
          };
          
          if (langMap[ext]) {
            structure.languages.add(langMap[ext]);
          }
        }
      }
      
      structure.languages = Array.from(structure.languages);
      this.fileStructure = structure;
      
    } catch (error) {
      console.error(chalk.yellow('Warning: Could not analyze project structure'), error.message);
    }

    return structure;
  }

  async analyzeDependencies() {
    const deps = {
      production: [],
      development: [],
      total: 0
    };

    try {
      if (this.type === 'node' || this.type === 'react' || this.type === 'vue' || this.type === 'nextjs') {
        const packageJsonPath = path.join(this.root, 'package.json');
        if (existsSync(packageJsonPath)) {
          const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf-8'));
          deps.production = Object.keys(packageJson.dependencies || {});
          deps.development = Object.keys(packageJson.devDependencies || {});
          deps.total = deps.production.length + deps.development.length;
        }
      } else if (this.type === 'python') {
        const reqPath = path.join(this.root, 'requirements.txt');
        if (existsSync(reqPath)) {
          const requirements = await fs.readFile(reqPath, 'utf-8');
          deps.production = requirements.split('\n').filter(line => line.trim() && !line.startsWith('#'));
          deps.total = deps.production.length;
        }
      }
    } catch (error) {
      console.error(chalk.yellow('Warning: Could not analyze dependencies'), error.message);
    }

    return deps;
  }

  async getGitInfo() {
    const gitInfo = {
      initialized: false,
      branch: null,
      remoteUrl: null,
      lastCommit: null
    };

    try {
      const gitDir = path.join(this.root, '.git');
      if (existsSync(gitDir)) {
        gitInfo.initialized = true;
        
        // Get current branch
        const headPath = path.join(gitDir, 'HEAD');
        if (existsSync(headPath)) {
          const head = await fs.readFile(headPath, 'utf-8');
          const match = head.match(/ref: refs\/heads\/(.+)/);
          if (match) {
            gitInfo.branch = match[1].trim();
          }
        }
        
        // Get remote URL
        const configPath = path.join(gitDir, 'config');
        if (existsSync(configPath)) {
          const config = await fs.readFile(configPath, 'utf-8');
          const urlMatch = config.match(/url = (.+)/);
          if (urlMatch) {
            gitInfo.remoteUrl = urlMatch[1].trim();
          }
        }
      }
    } catch (error) {
      console.error(chalk.yellow('Warning: Could not read git information'), error.message);
    }

    return gitInfo;
  }

  async initializeKiroDirectory(force = false) {
    if (existsSync(this.kiroDir) && !force) {
      throw new Error('Kiro directory already exists. Use --force to reinitialize.');
    }

    // Create directory structure
    const dirs = [
      this.kiroDir,
      path.join(this.kiroDir, 'hooks'),
      path.join(this.kiroDir, 'specs'),
      path.join(this.kiroDir, 'steering'),
      path.join(this.kiroDir, 'cache')
    ];

    for (const dir of dirs) {
      await fs.mkdir(dir, { recursive: true });
    }

    // Create default configuration
    const defaultConfig = {
      version: '1.0.0',
      projectName: path.basename(this.root),
      projectType: this.type,
      apiEndpoint: process.env.KIRO_API_ENDPOINT || 'https://api.kiro.aws.com',
      cacheEnabled: true,
      cacheTTL: 3600, // 1 hour
      requestLimit: {
        monthly: 1000,
        warning: 800
      },
      shellIntegration: {
        enabled: true,
        completions: true
      },
      preferences: {
        outputFormat: 'pretty', // pretty | json | minimal
        colorOutput: true,
        verbosity: 'normal' // quiet | normal | verbose
      }
    };

    await fs.writeFile(
      path.join(this.kiroDir, 'config.json'),
      JSON.stringify(defaultConfig, null, 2)
    );

    // Create sample hook
    const sampleHook = `// Sample Kiro CLI Hook
export const terminalOptimizer = {
  trigger: 'on_command_execution',
  priority: 10,
  
  async action(context) {
    // Analyze command patterns and suggest optimizations
    const { command, args, projectContext } = context;
    
    // Example: Suggest caching for repeated queries
    if (command === 'ask' && context.history.includes(args[0])) {
      return {
        suggestion: 'This query was recently executed. Consider using cached response.',
        cache: true
      };
    }
    
    return null;
  }
};`;

    await fs.writeFile(
      path.join(this.kiroDir, 'hooks', 'terminal-integration.js'),
      sampleHook
    );

    // Create sample spec
    const sampleSpec = `# Kiro CLI Enhancement Specification

## Overview
Extend Kiro's capabilities to terminal environments while maintaining spec-driven workflow.

## Requirements
1. Cross-platform terminal support (bash, zsh, PowerShell, fish)
2. Context-aware command execution
3. Integration with existing Kiro workflows
4. Smart caching to reduce API usage

## Features
- Natural language code queries
- Spec-driven code generation
- Automated code review
- AI-powered debugging assistance
- Performance optimization suggestions

## Technical Constraints
- Must work offline with cached responses
- Should minimize API calls through intelligent caching
- Must preserve existing terminal workflows`;

    await fs.writeFile(
      path.join(this.kiroDir, 'specs', 'cli-enhancement.md'),
      sampleSpec
    );

    // Create steering configuration
    const steeringConfig = {
      conversationStyle: 'technical_implementation',
      focusAreas: ['terminal_integration', 'developer_experience', 'performance'],
      avoidTopics: ['gui_development', 'web_interfaces'],
      responsePreferences: {
        codeStyle: 'modern_es6',
        explanationLevel: 'intermediate',
        includeExamples: true
      }
    };

    await fs.writeFile(
      path.join(this.kiroDir, 'steering', 'terminal-focus.json'),
      JSON.stringify(steeringConfig, null, 2)
    );

    this.config = defaultConfig;
    return true;
  }

  async loadConfig() {
    const configPath = path.join(this.kiroDir, 'config.json');
    
    if (existsSync(configPath)) {
      try {
        this.config = JSON.parse(await fs.readFile(configPath, 'utf-8'));
      } catch (error) {
        console.error(chalk.yellow('Warning: Could not load configuration'), error.message);
        this.config = {};
      }
    } else {
      this.config = {};
    }
    
    return this.config;
  }

  async saveConfig() {
    const configPath = path.join(this.kiroDir, 'config.json');
    await fs.writeFile(configPath, JSON.stringify(this.config, null, 2));
  }

  async getConfig(key) {
    if (!key) return this.config;
    
    const keys = key.split('.');
    let value = this.config;
    
    for (const k of keys) {
      value = value[k];
      if (value === undefined) return null;
    }
    
    return value;
  }

  async setConfig(key, value) {
    const keys = key.split('.');
    let obj = this.config;
    
    for (let i = 0; i < keys.length - 1; i++) {
      if (!obj[keys[i]]) obj[keys[i]] = {};
      obj = obj[keys[i]];
    }
    
    obj[keys[keys.length - 1]] = value;
    await this.saveConfig();
  }

  async getAllConfig() {
    return this.config;
  }

  async resetConfig() {
    await this.initializeKiroDirectory(true);
  }

  getConfigPath() {
    return path.join(this.kiroDir, 'config.json');
  }

  isInitialized() {
    return existsSync(this.kiroDir) && existsSync(path.join(this.kiroDir, 'config.json'));
  }

  async getFileContent(filePath) {
    const absolutePath = path.isAbsolute(filePath) ? filePath : path.join(this.root, filePath);
    
    if (!existsSync(absolutePath)) {
      throw new Error(`File not found: ${filePath}`);
    }
    
    return await fs.readFile(absolutePath, 'utf-8');
  }

  async getFilesMatching(pattern) {
    const files = await glob(pattern, { cwd: this.root });
    return files.map(file => path.join(this.root, file));
  }

  async loadSpecs() {
    const specsDir = path.join(this.kiroDir, 'specs');
    const specs = {};
    
    if (existsSync(specsDir)) {
      const files = await fs.readdir(specsDir);
      
      for (const file of files) {
        if (file.endsWith('.md') || file.endsWith('.json')) {
          const name = path.basename(file, path.extname(file));
          const content = await fs.readFile(path.join(specsDir, file), 'utf-8');
          specs[name] = content;
        }
      }
    }
    
    return specs;
  }

  async saveSpec(name, content) {
    const specsDir = path.join(this.kiroDir, 'specs');
    const extension = content.trim().startsWith('{') ? '.json' : '.md';
    await fs.writeFile(path.join(specsDir, `${name}${extension}`), content);
  }
}