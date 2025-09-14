#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import { ProjectContext } from './src/core/context.js';
import { RequestManager } from './src/core/request-manager.js';
import { ShellIntegration } from './src/integrations/shell.js';
import { KiroAPIBridge } from './src/core/api-bridge.js';
import { 
  askCommand, 
  generateCommand, 
  reviewCommand, 
  debugCommand,
  optimizeCommand,
  specCommand 
} from './src/commands/index.js';
import { displayWelcome, displayUsageStats } from './src/utils/display.js';
import { version } from './package.json' assert { type: 'json' };

const program = new Command();

// Initialize core components
const context = new ProjectContext(process.cwd());
const requestManager = new RequestManager();
const shellIntegration = new ShellIntegration();
const apiBridge = new KiroAPIBridge(requestManager);

// Configure CLI
program
  .name('kiro-cli')
  .description('Kiro Anywhere - Bring Kiro AI capabilities to any terminal')
  .version(version)
  .hook('preAction', async () => {
    // Ensure proper shell integration
    await shellIntegration.initialize();
    
    // Check for Kiro configuration
    if (!context.isInitialized() && process.argv[2] !== 'init') {
      console.log(chalk.yellow('⚠️  No Kiro configuration found. Run "kiro-cli init" first.'));
      process.exit(1);
    }
  });

// Initialize command
program
  .command('init')
  .description('Initialize Kiro CLI in current project')
  .option('-f, --force', 'Force re-initialization')
  .action(async (options) => {
    const spinner = ora('Initializing Kiro CLI...').start();
    
    try {
      // Detect project structure
      const projectInfo = await context.analyzeProject();
      
      spinner.text = 'Detecting project configuration...';
      
      // Create .kiro directory structure
      await context.initializeKiroDirectory(options.force);
      
      spinner.text = 'Setting up shell integration...';
      
      // Configure shell integration
      await shellIntegration.setup();
      
      spinner.succeed('Kiro CLI initialized successfully!');
      
      console.log('\n' + chalk.green('✓') + ' Project: ' + chalk.cyan(projectInfo.name));
      console.log(chalk.green('✓') + ' Type: ' + chalk.cyan(projectInfo.type));
      console.log(chalk.green('✓') + ' Root: ' + chalk.cyan(projectInfo.root));
      console.log('\n' + chalk.gray('Run "kiro-cli help" to see available commands'));
      
    } catch (error) {
      spinner.fail('Initialization failed');
      console.error(chalk.red(error.message));
      process.exit(1);
    }
  });

// Ask command - Natural language queries
program
  .command('ask <question>')
  .description('Ask Kiro a question about your code')
  .option('-f, --file <path>', 'Specify file context')
  .option('-s, --scope <scope>', 'Limit scope (frontend/backend/database/all)')
  .option('--no-cache', 'Disable response caching')
  .action(async (question, options) => {
    await askCommand(question, options, { context, apiBridge });
  });

// Generate command - Code generation from specs
program
  .command('generate')
  .description('Generate code from specification')
  .option('--spec <spec>', 'Inline specification')
  .option('--spec-file <path>', 'Path to specification file')
  .option('-o, --output <path>', 'Output directory')
  .option('--dry-run', 'Preview without generating files')
  .action(async (options) => {
    await generateCommand(options, { context, apiBridge });
  });

// Review command - Code review
program
  .command('review')
  .description('Review code for improvements')
  .option('--files <pattern>', 'File pattern to review (glob)')
  .option('--type <type>', 'Review type (security/performance/style/all)', 'all')
  .option('--fix', 'Apply suggested fixes automatically')
  .action(async (options) => {
    await reviewCommand(options, { context, apiBridge });
  });

// Debug command - AI-powered debugging
program
  .command('debug')
  .description('Debug an error with AI assistance')
  .option('--error <message>', 'Error message to debug')
  .option('--stack <trace>', 'Stack trace')
  .option('--file <path>', 'File where error occurred')
  .option('--line <number>', 'Line number of error')
  .option('--interactive', 'Interactive debugging session')
  .action(async (options) => {
    await debugCommand(options, { context, apiBridge });
  });

// Optimize command - Performance optimization
program
  .command('optimize')
  .description('Optimize code for performance')
  .option('--target <target>', 'Optimization target (speed/memory/size)', 'speed')
  .option('--files <pattern>', 'Files to optimize')
  .option('--profile', 'Include profiling analysis')
  .action(async (options) => {
    await optimizeCommand(options, { context, apiBridge });
  });

// Spec command - Specification management
program
  .command('spec <action>')
  .description('Manage project specifications')
  .option('--name <name>', 'Specification name')
  .option('--content <content>', 'Specification content')
  .action(async (action, options) => {
    await specCommand(action, options, { context, apiBridge });
  });

// Usage command - Show usage statistics
program
  .command('usage')
  .description('Display API usage statistics')
  .option('--detailed', 'Show detailed breakdown')
  .option('--reset', 'Reset local usage cache')
  .action(async (options) => {
    const stats = await requestManager.getUsageStats();
    displayUsageStats(stats, options.detailed);
    
    if (options.reset) {
      await requestManager.resetCache();
      console.log(chalk.green('✓') + ' Usage cache reset');
    }
  });

// Config command - Configuration management
program
  .command('config <action> [key] [value]')
  .description('Manage Kiro CLI configuration')
  .action(async (action, key, value) => {
    const configPath = context.getConfigPath();
    
    switch (action) {
      case 'get':
        const config = await context.getConfig(key);
        console.log(config);
        break;
        
      case 'set':
        await context.setConfig(key, value);
        console.log(chalk.green('✓') + ` Set ${key} = ${value}`);
        break;
        
      case 'list':
        const allConfig = await context.getAllConfig();
        console.log(JSON.stringify(allConfig, null, 2));
        break;
        
      case 'reset':
        await context.resetConfig();
        console.log(chalk.green('✓') + ' Configuration reset to defaults');
        break;
        
      default:
        console.error(chalk.red(`Unknown action: ${action}`));
        process.exit(1);
    }
  });

// Shell command - Shell integration utilities
program
  .command('shell <action>')
  .description('Shell integration utilities')
  .action(async (action) => {
    switch (action) {
      case 'detect':
        const shell = shellIntegration.detectShell();
        console.log('Detected shell: ' + chalk.cyan(shell));
        break;
        
      case 'install':
        await shellIntegration.installCompletions();
        console.log(chalk.green('✓') + ' Shell completions installed');
        break;
        
      case 'uninstall':
        await shellIntegration.uninstallCompletions();
        console.log(chalk.green('✓') + ' Shell completions removed');
        break;
        
      default:
        console.error(chalk.red(`Unknown action: ${action}`));
        process.exit(1);
    }
  });

// Interactive mode
program
  .command('interactive')
  .alias('i')
  .description('Start interactive Kiro session')
  .action(async () => {
    displayWelcome();
    
    let continueSession = true;
    
    while (continueSession) {
      const { command } = await inquirer.prompt([
        {
          type: 'list',
          name: 'command',
          message: 'What would you like to do?',
          choices: [
            { name: 'Ask a question', value: 'ask' },
            { name: 'Generate code', value: 'generate' },
            { name: 'Review code', value: 'review' },
            { name: 'Debug an issue', value: 'debug' },
            { name: 'Optimize performance', value: 'optimize' },
            { name: 'Check usage', value: 'usage' },
            { name: 'Exit', value: 'exit' }
          ]
        }
      ]);
      
      if (command === 'exit') {
        continueSession = false;
        console.log(chalk.cyan('\nGoodbye! 👋'));
      } else {
        // Execute selected command interactively
        await executeInteractiveCommand(command, { context, apiBridge, requestManager });
      }
    }
  });

// Helper function for interactive commands
async function executeInteractiveCommand(command, services) {
  switch (command) {
    case 'ask':
      const { question } = await inquirer.prompt([
        {
          type: 'input',
          name: 'question',
          message: 'What would you like to ask?'
        }
      ]);
      await askCommand(question, {}, services);
      break;
      
    case 'generate':
      const { spec } = await inquirer.prompt([
        {
          type: 'editor',
          name: 'spec',
          message: 'Enter your specification:'
        }
      ]);
      await generateCommand({ spec }, services);
      break;
      
    case 'review':
      const { files } = await inquirer.prompt([
        {
          type: 'input',
          name: 'files',
          message: 'Enter file pattern to review:',
          default: 'src/**/*.js'
        }
      ]);
      await reviewCommand({ files }, services);
      break;
      
    case 'debug':
      const debugAnswers = await inquirer.prompt([
        {
          type: 'input',
          name: 'error',
          message: 'Paste the error message:'
        }
      ]);
      await debugCommand(debugAnswers, services);
      break;
      
    case 'optimize':
      const { target } = await inquirer.prompt([
        {
          type: 'list',
          name: 'target',
          message: 'Select optimization target:',
          choices: ['speed', 'memory', 'size']
        }
      ]);
      await optimizeCommand({ target }, services);
      break;
      
    case 'usage':
      const stats = await services.requestManager.getUsageStats();
      displayUsageStats(stats, true);
      break;
  }
  
  console.log(''); // Add spacing between commands
}

// Global error handling
process.on('unhandledRejection', (error) => {
  console.error(chalk.red('\n❌ Unexpected error:'), error.message);
  if (process.env.DEBUG) {
    console.error(error.stack);
  }
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log(chalk.cyan('\n\nInterrupted. Goodbye! 👋'));
  process.exit(0);
});

// Parse arguments and run
program.parse(process.argv);

// Show help if no arguments
if (!process.argv.slice(2).length) {
  program.outputHelp();
}