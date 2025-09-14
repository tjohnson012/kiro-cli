#!/usr/bin/env node

import chalk from 'chalk';
import figlet from 'figlet';
import { execSync } from 'child_process';
import os from 'os';

console.log(
  chalk.cyan(
    figlet.textSync('Kiro CLI', {
      font: 'Standard',
      horizontalLayout: 'default'
    })
  )
);

console.log(chalk.green('\n✓ Installation successful!\n'));

// Display quick start guide
console.log(chalk.bold('Quick Start Guide:'));
console.log(chalk.gray('─'.repeat(50)));

console.log('\n' + chalk.cyan('1. Set your API key:'));
console.log('   ' + chalk.gray('export KIRO_API_KEY="your-api-key"'));
console.log('   ' + chalk.gray('Get your key from: https://kiro.aws.com/settings/api'));

console.log('\n' + chalk.cyan('2. Initialize in your project:'));
console.log('   ' + chalk.gray('cd your-project'));
console.log('   ' + chalk.gray('kiro-cli init'));

console.log('\n' + chalk.cyan('3. Try your first command:'));
console.log('   ' + chalk.gray('kiro-cli ask "How do I get started?"'));

console.log('\n' + chalk.cyan('4. Install shell integration (optional):'));
console.log('   ' + chalk.gray('kiro-cli shell install'));

// Detect shell and provide specific instructions
const shell = detectShell();
if (shell) {
  console.log('\n' + chalk.yellow(`Detected shell: ${shell}`));
  
  if (shell === 'zsh' && isOhMyZshInstalled()) {
    console.log(chalk.gray('  Oh My Zsh detected - special integration available'));
  }
}

// Check for common issues
checkEnvironment();

console.log('\n' + chalk.gray('─'.repeat(50)));
console.log(chalk.bold('\nNeed help?'));
console.log('  Documentation: ' + chalk.cyan('https://github.com/kiro-cli/kiro-cli'));
console.log('  Run: ' + chalk.cyan('kiro-cli --help') + ' for available commands');
console.log('\n' + chalk.green('Happy coding with Kiro CLI! 🚀\n'));

function detectShell() {
  if (process.env.ZSH_VERSION) return 'zsh';
  if (process.env.BASH_VERSION) return 'bash';
  if (process.env.FISH_VERSION) return 'fish';
  if (process.env.PSModulePath) return 'powershell';
  
  const shellEnv = process.env.SHELL;
  if (shellEnv) {
    if (shellEnv.includes('zsh')) return 'zsh';
    if (shellEnv.includes('bash')) return 'bash';
    if (shellEnv.includes('fish')) return 'fish';
  }
  
  if (process.platform === 'win32') return 'powershell';
  return null;
}

function isOhMyZshInstalled() {
  try {
    const homeDir = os.homedir();
    const fs = require('fs');
    return fs.existsSync(`${homeDir}/.oh-my-zsh`);
  } catch {
    return false;
  }
}

function checkEnvironment() {
  const warnings = [];
  
  // Check Node.js version
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.split('.')[0].substring(1));
  if (majorVersion < 16) {
    warnings.push(`Node.js version ${nodeVersion} detected. Kiro CLI requires Node.js 16 or higher.`);
  }
  
  // Check for API key
  if (!process.env.KIRO_API_KEY) {
    warnings.push('KIRO_API_KEY environment variable not set.');
  }
  
  // Check for git
  try {
    execSync('git --version', { stdio: 'ignore' });
  } catch {
    warnings.push('Git not found. Some features may be limited.');
  }
  
  if (warnings.length > 0) {
    console.log('\n' + chalk.yellow('⚠️  Warnings:'));
    warnings.forEach(warning => {
      console.log(chalk.yellow('  • ' + warning));
    });
  }
}