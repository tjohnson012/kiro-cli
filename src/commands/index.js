import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs/promises';
import path from 'path';
import { existsSync } from 'fs';
import inquirer from 'inquirer';

export async function askCommand(question, options, { context, apiBridge }) {
  try {
    // Initialize request manager if needed
    if (!apiBridge.requestManager.initialized) {
      await apiBridge.requestManager.initialize(context.root);
    }

    // Check usage before making request
    const cost = apiBridge.requestManager.estimateRequestCost('ask', { question });
    if (cost.willExceed && !options.force) {
      const { proceed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'proceed',
          message: `This may exceed your monthly limit. Continue anyway?`,
          default: false
        }
      ]);
      
      if (!proceed) {
        console.log(chalk.yellow('Request cancelled'));
        return;
      }
    }

    // Prepare context
    const requestContext = {
      projectType: context.type,
      scope: options.scope
    };

    // Add file content if specified
    if (options.file) {
      requestContext.fileContent = await context.getFileContent(options.file);
      console.log(chalk.gray(`→ Using file context: ${options.file}`));
    }

    // Make request
    const response = await apiBridge.askQuestion(question, requestContext);

    // Display response
    console.log('\n' + chalk.cyan('Kiro says:'));
    console.log(formatResponse(response.answer));

    // Show code if present
    if (response.code) {
      console.log('\n' + chalk.cyan('Suggested code:'));
      console.log(chalk.gray('─'.repeat(50)));
      console.log(highlightCode(response.code, response.language || 'javascript'));
      console.log(chalk.gray('─'.repeat(50)));
    }

    // Show references if present
    if (response.references && response.references.length > 0) {
      console.log('\n' + chalk.cyan('References:'));
      response.references.forEach((ref, i) => {
        console.log(chalk.gray(`  ${i + 1}. ${ref}`));
      });
    }

  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

export async function generateCommand(options, { context, apiBridge }) {
  try {
    // Initialize request manager
    if (!apiBridge.requestManager.initialized) {
      await apiBridge.requestManager.initialize(context.root);
    }

    // Get specification
    let spec;
    if (options.spec) {
      spec = options.spec;
    } else if (options.specFile) {
      spec = await fs.readFile(options.specFile, 'utf-8');
    } else {
      // Interactive mode
      const { specInput } = await inquirer.prompt([
        {
          type: 'editor',
          name: 'specInput',
          message: 'Enter your specification (opens in editor):'
        }
      ]);
      spec = specInput;
    }

    if (!spec || spec.trim().length === 0) {
      console.error(chalk.red('Error: No specification provided'));
      return;
    }

    // Check usage
    const cost = apiBridge.requestManager.estimateRequestCost('generate', { spec });
    if (cost.willExceed) {
      const { proceed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'proceed',
          message: `This may exceed your monthly limit. Continue anyway?`,
          default: false
        }
      ]);
      
      if (!proceed) {
        console.log(chalk.yellow('Request cancelled'));
        return;
      }
    }

    // Determine output directory
    const outputDir = options.output || process.cwd();

    // Show preview if dry-run
    if (options.dryRun) {
      console.log(chalk.cyan('\n🔍 Dry Run - Preview Only\n'));
    }

    // Generate code
    const response = await apiBridge.generateCode(spec, {
      language: context.type,
      framework: detectFramework(context),
      includeTests: !options.noTests,
      includeComments: !options.noComments
    });

    // Display generated files
    console.log('\n' + chalk.cyan('Generated files:'));
    
    for (const file of response.files) {
      const filePath = path.join(outputDir, file.path);
      console.log(chalk.green('  ✓ ') + file.path);
      
      if (!options.dryRun) {
        // Create directory if needed
        const dir = path.dirname(filePath);
        await fs.mkdir(dir, { recursive: true });
        
        // Write file
        await fs.writeFile(filePath, file.content);
      } else {
        // Show preview
        console.log(chalk.gray('    Preview:'));
        console.log(indent(truncate(file.content, 200), 4));
      }
    }

    if (!options.dryRun) {
      console.log('\n' + chalk.green('✓') + ' Code generation complete!');
      
      // Show next steps
      if (response.nextSteps) {
        console.log('\n' + chalk.cyan('Next steps:'));
        response.nextSteps.forEach((step, i) => {
          console.log(chalk.gray(`  ${i + 1}. ${step}`));
        });
      }
    }

  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

export async function reviewCommand(options, { context, apiBridge }) {
  try {
    // Initialize request manager
    if (!apiBridge.requestManager.initialized) {
      await apiBridge.requestManager.initialize(context.root);
    }

    // Get files to review
    const pattern = options.files || 'src/**/*.{js,jsx,ts,tsx,py,java,rs,go}';
    const files = await context.getFilesMatching(pattern);
    
    if (files.length === 0) {
      console.log(chalk.yellow('No files found matching pattern:'), pattern);
      return;
    }

    console.log(chalk.cyan(`Reviewing ${files.length} files...`));
    
    // Read file contents
    const fileContents = [];
    for (const file of files.slice(0, 10)) { // Limit to 10 files for API constraints
      const content = await fs.readFile(file, 'utf-8');
      fileContents.push({
        path: path.relative(context.root, file),
        content: content
      });
    }

    // Check usage
    const cost = apiBridge.requestManager.estimateRequestCost('review', { files: fileContents });
    if (cost.willExceed) {
      const { proceed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'proceed',
          message: `This may exceed your monthly limit. Continue anyway?`,
          default: false
        }
      ]);
      
      if (!proceed) {
        console.log(chalk.yellow('Request cancelled'));
        return;
      }
    }

    // Perform review
    const response = await apiBridge.reviewCode(fileContents, {
      type: options.type || 'all',
      fix: options.fix || false
    });

    // Display results
    console.log('\n' + chalk.cyan('Code Review Results:'));
    console.log(chalk.gray('═'.repeat(50)));

    // Summary
    if (response.summary) {
      console.log('\n' + chalk.bold('Summary:'));
      console.log(response.summary);
    }

    // Issues by severity
    const severities = ['critical', 'high', 'medium', 'low', 'info'];
    const severityColors = {
      critical: 'red',
      high: 'redBright',
      medium: 'yellow',
      low: 'yellowBright',
      info: 'gray'
    };

    for (const severity of severities) {
      const issues = response.issues.filter(i => i.severity === severity);
      if (issues.length > 0) {
        console.log('\n' + chalk[severityColors[severity]].bold(`${severity.toUpperCase()} (${issues.length}):`));
        
        for (const issue of issues) {
          console.log('\n' + chalk[severityColors[severity]](`  ● ${issue.title}`));
          console.log(chalk.gray(`    File: ${issue.file}:${issue.line || '?'}`));
          console.log(chalk.gray(`    ${issue.description}`));
          
          if (issue.suggestion) {
            console.log(chalk.green(`    Suggestion: ${issue.suggestion}`));
          }
          
          if (issue.code && options.verbose) {
            console.log(chalk.gray('    Code:'));
            console.log(indent(highlightCode(issue.code, 'javascript'), 6));
          }
        }
      }
    }

    // Apply fixes if requested
    if (options.fix && response.fixes && response.fixes.length > 0) {
      console.log('\n' + chalk.cyan('Applying fixes...'));
      
      for (const fix of response.fixes) {
        const filePath = path.join(context.root, fix.file);
        const content = await fs.readFile(filePath, 'utf-8');
        const fixed = applyFix(content, fix);
        await fs.writeFile(filePath, fixed);
        console.log(chalk.green('  ✓ ') + fix.file + ': ' + fix.description);
      }
      
      console.log('\n' + chalk.green('✓') + ' Fixes applied successfully');
    }

    // Score
    if (response.score !== undefined) {
      const scoreColor = response.score >= 80 ? 'green' : response.score >= 60 ? 'yellow' : 'red';
      console.log('\n' + chalk[scoreColor].bold(`Overall Score: ${response.score}/100`));
    }

  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

export async function debugCommand(options, { context, apiBridge }) {
  try {
    // Initialize request manager
    if (!apiBridge.requestManager.initialized) {
      await apiBridge.requestManager.initialize(context.root);
    }

    let errorInfo = {};

    if (options.interactive) {
      // Interactive mode
      const answers = await inquirer.prompt([
        {
          type: 'input',
          name: 'error',
          message: 'Paste the error message:'
        },
        {
          type: 'input',
          name: 'file',
          message: 'File where error occurred (optional):'
        },
        {
          type: 'input',
          name: 'line',
          message: 'Line number (optional):'
        }
      ]);
      
      errorInfo = answers;
    } else {
      errorInfo = {
        message: options.error,
        stack: options.stack,
        file: options.file,
        line: options.line
      };
    }

    if (!errorInfo.message) {
      console.error(chalk.red('Error: No error message provided'));
      return;
    }

    // Add file context if available
    if (errorInfo.file && existsSync(path.join(context.root, errorInfo.file))) {
      errorInfo.context = await context.getFileContent(errorInfo.file);
    }

    // Check usage
    const cost = apiBridge.requestManager.estimateRequestCost('debug', errorInfo);
    if (cost.willExceed) {
      const { proceed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'proceed',
          message: `This may exceed your monthly limit. Continue anyway?`,
          default: false
        }
      ]);
      
      if (!proceed) {
        console.log(chalk.yellow('Request cancelled'));
        return;
      }
    }

    // Analyze error
    const response = await apiBridge.debugError(errorInfo, {
      interactive: options.interactive
    });

    // Display analysis
    console.log('\n' + chalk.cyan('Debug Analysis:'));
    console.log(chalk.gray('═'.repeat(50)));

    // Error diagnosis
    console.log('\n' + chalk.bold('Diagnosis:'));
    console.log(response.diagnosis);

    // Root cause
    if (response.rootCause) {
      console.log('\n' + chalk.bold('Root Cause:'));
      console.log(chalk.yellow(response.rootCause));
    }

    // Solution
    console.log('\n' + chalk.bold('Solution:'));
    console.log(chalk.green(response.solution));

    // Code fix
    if (response.codeFix) {
      console.log('\n' + chalk.bold('Suggested Fix:'));
      console.log(chalk.gray('─'.repeat(50)));
      console.log(highlightCode(response.codeFix, response.language || 'javascript'));
      console.log(chalk.gray('─'.repeat(50)));
      
      if (errorInfo.file && options.fix) {
        const { applyFix } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'applyFix',
            message: 'Apply this fix to the file?',
            default: true
          }
        ]);
        
        if (applyFix) {
          const filePath = path.join(context.root, errorInfo.file);
          await fs.writeFile(filePath, response.codeFix);
          console.log(chalk.green('✓') + ' Fix applied to ' + errorInfo.file);
        }
      }
    }

    // Prevention tips
    if (response.prevention && response.prevention.length > 0) {
      console.log('\n' + chalk.bold('Prevention Tips:'));
      response.prevention.forEach((tip, i) => {
        console.log(chalk.gray(`  ${i + 1}. ${tip}`));
      });
    }

    // Related resources
    if (response.resources && response.resources.length > 0) {
      console.log('\n' + chalk.bold('Resources:'));
      response.resources.forEach((resource, i) => {
        console.log(chalk.gray(`  ${i + 1}. ${resource}`));
      });
    }

  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

export async function optimizeCommand(options, { context, apiBridge }) {
  try {
    // Initialize request manager
    if (!apiBridge.requestManager.initialized) {
      await apiBridge.requestManager.initialize(context.root);
    }

    // Get files to optimize
    const pattern = options.files || 'src/**/*.{js,jsx,ts,tsx}';
    const files = await context.getFilesMatching(pattern);
    
    if (files.length === 0) {
      console.log(chalk.yellow('No files found matching pattern:'), pattern);
      return;
    }

    console.log(chalk.cyan(`Analyzing ${files.length} files for optimization...`));
    
    // Read file contents
    const fileContents = [];
    for (const file of files.slice(0, 5)) { // Limit to 5 files for API constraints
      const content = await fs.readFile(file, 'utf-8');
      fileContents.push({
        path: path.relative(context.root, file),
        content: content
      });
    }

    // Check usage
    const cost = apiBridge.requestManager.estimateRequestCost('optimize', { files: fileContents });
    if (cost.willExceed) {
      const { proceed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'proceed',
          message: `This may exceed your monthly limit. Continue anyway?`,
          default: false
        }
      ]);
      
      if (!proceed) {
        console.log(chalk.yellow('Request cancelled'));
        return;
      }
    }

    // Perform optimization analysis
    const response = await apiBridge.optimizeCode(fileContents, {
      target: options.target || 'speed',
      profile: options.profile || false
    });

    // Display results
    console.log('\n' + chalk.cyan('Optimization Analysis:'));
    console.log(chalk.gray('═'.repeat(50)));

    // Summary
    if (response.summary) {
      console.log('\n' + chalk.bold('Summary:'));
      console.log(response.summary);
    }

    // Optimizations by impact
    const impacts = ['high', 'medium', 'low'];
    const impactColors = {
      high: 'green',
      medium: 'yellow',
      low: 'gray'
    };

    for (const impact of impacts) {
      const opts = response.optimizations.filter(o => o.impact === impact);
      if (opts.length > 0) {
        console.log('\n' + chalk[impactColors[impact]].bold(`${impact.toUpperCase()} IMPACT (${opts.length}):`));
        
        for (const opt of opts) {
          console.log('\n' + chalk[impactColors[impact]](`  ● ${opt.title}`));
          console.log(chalk.gray(`    File: ${opt.file}`));
          console.log(chalk.gray(`    ${opt.description}`));
          
          if (opt.metrics) {
            console.log(chalk.cyan(`    Expected improvement: ${opt.metrics}`));
          }
          
          if (opt.code) {
            console.log(chalk.gray('    Before:'));
            console.log(indent(truncate(opt.code.before, 150), 6));
            console.log(chalk.gray('    After:'));
            console.log(indent(highlightCode(truncate(opt.code.after, 150), 'javascript'), 6));
          }
        }
      }
    }

    // Profiling results
    if (options.profile && response.profiling) {
      console.log('\n' + chalk.bold('Profiling Results:'));
      console.log(chalk.gray('─'.repeat(50)));
      
      for (const [metric, value] of Object.entries(response.profiling)) {
        console.log(`  ${metric}: ${value}`);
      }
    }

    // Performance score
    if (response.performanceScore !== undefined) {
      const scoreColor = response.performanceScore >= 80 ? 'green' : response.performanceScore >= 60 ? 'yellow' : 'red';
      console.log('\n' + chalk[scoreColor].bold(`Performance Score: ${response.performanceScore}/100`));
    }

    // Apply optimizations if requested
    if (options.apply && response.optimizations.length > 0) {
      const { confirmApply } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'confirmApply',
          message: `Apply ${response.optimizations.length} optimizations?`,
          default: false
        }
      ]);
      
      if (confirmApply) {
        console.log('\n' + chalk.cyan('Applying optimizations...'));
        
        for (const opt of response.optimizations) {
          if (opt.code && opt.code.after) {
            const filePath = path.join(context.root, opt.file);
            await fs.writeFile(filePath, opt.code.after);
            console.log(chalk.green('  ✓ ') + opt.file + ': ' + opt.title);
          }
        }
        
        console.log('\n' + chalk.green('✓') + ' Optimizations applied successfully');
      }
    }

  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

export async function specCommand(action, options, { context, apiBridge }) {
  try {
    switch (action) {
      case 'list':
        const specs = await context.loadSpecs();
        if (Object.keys(specs).length === 0) {
          console.log(chalk.yellow('No specifications found'));
        } else {
          console.log(chalk.cyan('Available specifications:'));
          for (const [name, content] of Object.entries(specs)) {
            const preview = content.substring(0, 100).replace(/\n/g, ' ');
            console.log(chalk.green('  ● ') + name);
            console.log(chalk.gray('    ' + preview + '...'));
          }
        }
        break;
        
      case 'create':
        if (!options.name) {
          const { specName } = await inquirer.prompt([
            {
              type: 'input',
              name: 'specName',
              message: 'Specification name:'
            }
          ]);
          options.name = specName;
        }
        
        let content = options.content;
        if (!content) {
          const { specContent } = await inquirer.prompt([
            {
              type: 'editor',
              name: 'specContent',
              message: 'Enter specification content:'
            }
          ]);
          content = specContent;
        }
        
        await context.saveSpec(options.name, content);
        console.log(chalk.green('✓') + ' Specification created: ' + options.name);
        break;
        
      case 'show':
        if (!options.name) {
          const specs = await context.loadSpecs();
          const { specName } = await inquirer.prompt([
            {
              type: 'list',
              name: 'specName',
              message: 'Select specification:',
              choices: Object.keys(specs)
            }
          ]);
          options.name = specName;
        }
        
        const allSpecs = await context.loadSpecs();
        const spec = allSpecs[options.name];
        
        if (!spec) {
          console.log(chalk.red('Specification not found:'), options.name);
        } else {
          console.log(chalk.cyan(`Specification: ${options.name}`));
          console.log(chalk.gray('─'.repeat(50)));
          console.log(spec);
          console.log(chalk.gray('─'.repeat(50)));
        }
        break;
        
      case 'delete':
        if (!options.name) {
          const specs = await context.loadSpecs();
          const { specName } = await inquirer.prompt([
            {
              type: 'list',
              name: 'specName',
              message: 'Select specification to delete:',
              choices: Object.keys(specs)
            }
          ]);
          options.name = specName;
        }
        
        const specPath = path.join(context.kiroDir, 'specs', `${options.name}.md`);
        const jsonPath = path.join(context.kiroDir, 'specs', `${options.name}.json`);
        
        if (existsSync(specPath)) {
          await fs.unlink(specPath);
        } else if (existsSync(jsonPath)) {
          await fs.unlink(jsonPath);
        } else {
          console.log(chalk.red('Specification not found:'), options.name);
          return;
        }
        
        console.log(chalk.green('✓') + ' Specification deleted: ' + options.name);
        break;
        
      default:
        console.error(chalk.red(`Unknown action: ${action}`));
        console.log('Available actions: list, create, show, delete');
    }
  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

// Helper functions
function formatResponse(text) {
  // Format markdown-like text for terminal display
  return text
    .replace(/\*\*(.*?)\*\*/g, chalk.bold('$1'))
    .replace(/\*(.*?)\*/g, chalk.italic('$1'))
    .replace(/`(.*?)`/g, chalk.cyan('$1'))
    .replace(/^#+ (.+)$/gm, (match, title) => chalk.bold.underline(title))
    .replace(/^- (.+)$/gm, (match, item) => chalk.gray('  • ') + item);
}

function highlightCode(code, language) {
  // Simple syntax highlighting for terminal
  if (language === 'javascript' || language === 'typescript') {
    return code
      .replace(/\b(const|let|var|function|class|if|else|for|while|return|import|export|from|async|await)\b/g, chalk.blue('$1'))
      .replace(/\b(true|false|null|undefined)\b/g, chalk.yellow('$1'))
      .replace(/(["'])(?:(?=(\\?))\2.)*?\1/g, chalk.green('$&'))
      .replace(/\/\/.*/g, chalk.gray('$&'))
      .replace(/\/\*[\s\S]*?\*\//g, chalk.gray('$&'));
  }
  return code;
}

function indent(text, spaces) {
  const padding = ' '.repeat(spaces);
  return text.split('\n').map(line => padding + line).join('\n');
}

function truncate(text, maxLength) {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

function detectFramework(context) {
  // Detect specific framework from project context
  if (context.type === 'react') return 'react';
  if (context.type === 'vue') return 'vue';
  if (context.type === 'angular') return 'angular';
  if (context.type === 'nextjs') return 'nextjs';
  return null;
}

function applyFix(content, fix) {
  // Apply a code fix to file content
  if (fix.type === 'replace') {
    return content.replace(fix.search, fix.replace);
  } else if (fix.type === 'insert') {
    const lines = content.split('\n');
    lines.splice(fix.line, 0, fix.content);
    return lines.join('\n');
  }
  return content;
}