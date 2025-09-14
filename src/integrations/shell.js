import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { existsSync } from 'fs';
import { execSync } from 'child_process';
import chalk from 'chalk';

export class ShellIntegration {
  constructor() {
    this.shell = null;
    this.homeDir = os.homedir();
    this.shellConfigs = {
      bash: ['.bashrc', '.bash_profile'],
      zsh: ['.zshrc', '.zprofile'],
      fish: ['.config/fish/config.fish'],
      powershell: ['Documents/PowerShell/Microsoft.PowerShell_profile.ps1']
    };
  }

  async initialize() {
    this.shell = this.detectShell();
    await this.checkCompatibility();
  }

  detectShell() {
    // Check environment variables
    if (process.env.ZSH_VERSION) return 'zsh';
    if (process.env.BASH_VERSION) return 'bash';
    if (process.env.FISH_VERSION) return 'fish';
    if (process.env.PSModulePath) return 'powershell';
    
    // Check parent process
    try {
      const parentProcess = execSync('ps -p $PPID -o comm=', { encoding: 'utf-8' }).trim();
      if (parentProcess.includes('zsh')) return 'zsh';
      if (parentProcess.includes('bash')) return 'bash';
      if (parentProcess.includes('fish')) return 'fish';
      if (parentProcess.includes('powershell') || parentProcess.includes('pwsh')) return 'powershell';
    } catch (error) {
      // Fallback to environment check
    }
    
    // Check SHELL environment variable
    const shellEnv = process.env.SHELL;
    if (shellEnv) {
      if (shellEnv.includes('zsh')) return 'zsh';
      if (shellEnv.includes('bash')) return 'bash';
      if (shellEnv.includes('fish')) return 'fish';
    }
    
    // Default based on OS
    if (process.platform === 'win32') return 'powershell';
    return 'bash';
  }

  async checkCompatibility() {
    const issues = [];
    
    // Check for oh-my-zsh conflicts
    if (this.shell === 'zsh') {
      const omzPath = path.join(this.homeDir, '.oh-my-zsh');
      if (existsSync(omzPath)) {
        // Check for conflicting plugins
        const zshrcPath = path.join(this.homeDir, '.zshrc');
        if (existsSync(zshrcPath)) {
          const zshrc = await fs.readFile(zshrcPath, 'utf-8');
          if (zshrc.includes('plugins=(') && zshrc.includes('kiro')) {
            issues.push('Detected potential oh-my-zsh plugin conflict');
          }
        }
      }
    }
    
    // Check for PowerShell execution policy on Windows
    if (this.shell === 'powershell') {
      try {
        const policy = execSync('powershell -Command "Get-ExecutionPolicy"', { encoding: 'utf-8' }).trim();
        if (policy === 'Restricted') {
          issues.push('PowerShell execution policy is restricted. Run: Set-ExecutionPolicy RemoteSigned -Scope CurrentUser');
        }
      } catch (error) {
        issues.push('Could not check PowerShell execution policy');
      }
    }
    
    if (issues.length > 0) {
      console.log(chalk.yellow('\n⚠️  Shell compatibility issues detected:'));
      issues.forEach(issue => console.log(chalk.yellow(`   - ${issue}`)));
    }
    
    return issues;
  }

  async setup() {
    const setupFunctions = {
      bash: () => this.setupBash(),
      zsh: () => this.setupZsh(),
      fish: () => this.setupFish(),
      powershell: () => this.setupPowerShell()
    };
    
    const setupFunc = setupFunctions[this.shell];
    if (setupFunc) {
      await setupFunc();
    } else {
      console.log(chalk.yellow(`Shell integration not available for ${this.shell}`));
    }
  }

  async setupBash() {
    const completionScript = this.generateBashCompletion();
    const initScript = this.generateBashInit();
    
    // Write completion script
    const completionPath = path.join(this.homeDir, '.kiro-cli-completion.bash');
    await fs.writeFile(completionPath, completionScript);
    
    // Add to .bashrc
    const bashrcPath = path.join(this.homeDir, '.bashrc');
    const sourceCommand = `\n# Kiro CLI integration\nsource ~/.kiro-cli-completion.bash\n${initScript}\n`;
    
    await this.appendToConfig(bashrcPath, sourceCommand, '# Kiro CLI integration');
    
    console.log(chalk.green('✓') + ' Bash integration installed');
    console.log(chalk.gray('  Restart your shell or run: source ~/.bashrc'));
  }

  async setupZsh() {
    const completionScript = this.generateZshCompletion();
    const initScript = this.generateZshInit();
    
    // Write completion script
    const completionPath = path.join(this.homeDir, '.kiro-cli-completion.zsh');
    await fs.writeFile(completionPath, completionScript);
    
    // Add to .zshrc
    const zshrcPath = path.join(this.homeDir, '.zshrc');
    const sourceCommand = `\n# Kiro CLI integration\nsource ~/.kiro-cli-completion.zsh\n${initScript}\n`;
    
    await this.appendToConfig(zshrcPath, sourceCommand, '# Kiro CLI integration');
    
    // Handle oh-my-zsh if present
    await this.handleOhMyZsh();
    
    console.log(chalk.green('✓') + ' Zsh integration installed');
    console.log(chalk.gray('  Restart your shell or run: source ~/.zshrc'));
  }

  async setupFish() {
    const completionScript = this.generateFishCompletion();
    const initScript = this.generateFishInit();
    
    // Ensure fish config directory exists
    const fishConfigDir = path.join(this.homeDir, '.config', 'fish');
    await fs.mkdir(fishConfigDir, { recursive: true });
    
    // Write completion script
    const completionDir = path.join(fishConfigDir, 'completions');
    await fs.mkdir(completionDir, { recursive: true });
    const completionPath = path.join(completionDir, 'kiro-cli.fish');
    await fs.writeFile(completionPath, completionScript);
    
    // Add init script to config
    const configPath = path.join(fishConfigDir, 'config.fish');
    await this.appendToConfig(configPath, initScript, '# Kiro CLI integration');
    
    console.log(chalk.green('✓') + ' Fish integration installed');
    console.log(chalk.gray('  Restart your shell or run: source ~/.config/fish/config.fish'));
  }

  async setupPowerShell() {
    const completionScript = this.generatePowerShellCompletion();
    const initScript = this.generatePowerShellInit();
    
    // Get PowerShell profile path
    const profileDir = path.join(this.homeDir, 'Documents', 'PowerShell');
    await fs.mkdir(profileDir, { recursive: true });
    
    const profilePath = path.join(profileDir, 'Microsoft.PowerShell_profile.ps1');
    
    // Combine scripts
    const fullScript = `\n# Kiro CLI integration\n${completionScript}\n${initScript}\n`;
    
    await this.appendToConfig(profilePath, fullScript, '# Kiro CLI integration');
    
    console.log(chalk.green('✓') + ' PowerShell integration installed');
    console.log(chalk.gray('  Restart PowerShell or run: . $PROFILE'));
  }

  async handleOhMyZsh() {
    const omzPath = path.join(this.homeDir, '.oh-my-zsh');
    if (!existsSync(omzPath)) return;
    
    // Create custom plugin for oh-my-zsh
    const pluginDir = path.join(omzPath, 'custom', 'plugins', 'kiro-cli');
    await fs.mkdir(pluginDir, { recursive: true });
    
    // Write plugin file
    const pluginContent = `# Kiro CLI oh-my-zsh plugin
alias k="kiro-cli"
alias ka="kiro-cli ask"
alias kg="kiro-cli generate"
alias kr="kiro-cli review"
alias kd="kiro-cli debug"
alias ko="kiro-cli optimize"
alias ki="kiro-cli interactive"

# Quick functions
kiro-ask() {
  kiro-cli ask "$*"
}

kiro-fix() {
  kiro-cli debug --error "$*" --fix
}`;
    
    await fs.writeFile(path.join(pluginDir, 'kiro-cli.plugin.zsh'), pluginContent);
    
    console.log(chalk.gray('  Created oh-my-zsh plugin. Add "kiro-cli" to your plugins list in .zshrc'));
  }

  generateBashCompletion() {
    return `# Kiro CLI Bash Completion
_kiro_cli_completion() {
  local cur prev opts
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  
  # Main commands
  opts="init ask generate review debug optimize spec usage config shell interactive help"
  
  case "\${prev}" in
    kiro-cli)
      COMPREPLY=( $(compgen -W "\${opts}" -- \${cur}) )
      return 0
      ;;
    ask)
      COMPREPLY=( $(compgen -f -- \${cur}) )
      return 0
      ;;
    generate)
      local sub_opts="--spec --spec-file --output --dry-run"
      COMPREPLY=( $(compgen -W "\${sub_opts}" -- \${cur}) )
      return 0
      ;;
    review)
      local sub_opts="--files --type --fix"
      COMPREPLY=( $(compgen -W "\${sub_opts}" -- \${cur}) )
      return 0
      ;;
    debug)
      local sub_opts="--error --stack --file --line --interactive"
      COMPREPLY=( $(compgen -W "\${sub_opts}" -- \${cur}) )
      return 0
      ;;
    optimize)
      local sub_opts="--target --files --profile"
      COMPREPLY=( $(compgen -W "\${sub_opts}" -- \${cur}) )
      return 0
      ;;
    config)
      local sub_opts="get set list reset"
      COMPREPLY=( $(compgen -W "\${sub_opts}" -- \${cur}) )
      return 0
      ;;
    shell)
      local sub_opts="detect install uninstall"
      COMPREPLY=( $(compgen -W "\${sub_opts}" -- \${cur}) )
      return 0
      ;;
  esac
}

complete -F _kiro_cli_completion kiro-cli
`;
  }}