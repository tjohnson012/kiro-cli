import chalk from 'chalk';
import Table from 'cli-table3';
import figlet from 'figlet';

export function displayWelcome() {
  console.clear();
  console.log(
    chalk.cyan(
      figlet.textSync('Kiro CLI', {
        font: 'Standard',
        horizontalLayout: 'default',
        verticalLayout: 'default'
      })
    )
  );
  console.log(chalk.gray('  Bring Kiro AI capabilities to any terminal\n'));
  console.log(chalk.gray('  Version: 1.0.0 | Type "help" for commands\n'));
  console.log(chalk.gray('═'.repeat(50)) + '\n');
}

export function displayUsageStats(stats, detailed = false) {
  console.log('\n' + chalk.cyan.bold('Usage Statistics'));
  console.log(chalk.gray('═'.repeat(50)));

  // Summary table
  const summaryTable = new Table({
    head: [chalk.cyan('Period'), chalk.cyan('Requests'), chalk.cyan('Tokens'), chalk.cyan('Cost')],
    colWidths: [15, 15, 15, 15]
  });

  summaryTable.push(
    ['Today', stats.today.requests, stats.today.tokens, `$${stats.today.cost.toFixed(2)}`],
    ['This Month', stats.monthly.requests, stats.monthly.tokens, `$${stats.monthly.cost.toFixed(2)}`]
  );

  console.log(summaryTable.toString());

  // Usage bar
  const percentage = stats.percentage || 0;
  const barLength = 40;
  const filledLength = Math.round((percentage / 100) * barLength);
  const bar = '█'.repeat(filledLength) + '░'.repeat(barLength - filledLength);
  
  const barColor = percentage >= 90 ? chalk.red : percentage >= 70 ? chalk.yellow : chalk.green;
  
  console.log('\n' + chalk.bold('Monthly Limit:'));
  console.log(barColor(bar) + ` ${percentage.toFixed(1)}%`);
  console.log(chalk.gray(`${stats.monthly.requests} / ${stats.limit} requests used`));
  console.log(chalk.gray(`${stats.remaining} requests remaining`));

  // Detailed breakdown
  if (detailed && stats.today.breakdown) {
    console.log('\n' + chalk.bold('Today\'s Breakdown:'));
    const breakdownTable = new Table({
      head: [chalk.cyan('Operation'), chalk.cyan('Count')],
      colWidths: [25, 15]
    });

    for (const [operation, count] of Object.entries(stats.today.breakdown)) {
      breakdownTable.push([operation, count]);
    }

    console.log(breakdownTable.toString());
  }

  // Warnings
  if (percentage >= 90) {
    console.log('\n' + chalk.red.bold('⚠️  WARNING: Approaching monthly limit!'));
    console.log(chalk.red('   Consider upgrading your plan or optimizing usage.'));
  } else if (percentage >= 70) {
    console.log('\n' + chalk.yellow.bold('⚠️  NOTICE: High usage detected'));
    console.log(chalk.yellow(`   You've used ${percentage.toFixed(1)}% of your monthly limit.`));
  }

  // Tips
  if (stats.monthly.requests > 50 && !detailed) {
    console.log('\n' + chalk.gray('Tip: Use --detailed flag for breakdown by operation'));
  }
}

export function displayError(error, verbose = false) {
  console.error('\n' + chalk.red.bold('❌ Error:'), chalk.red(error.message));
  
  if (verbose && error.stack) {
    console.error('\n' + chalk.gray('Stack trace:'));
    console.error(chalk.gray(error.stack));
  }
  
  // Provide helpful suggestions based on error type
  if (error.message.includes('API key')) {
    console.log('\n' + chalk.yellow('💡 Suggestion:'));
    console.log(chalk.gray('  1. Set your API key: export KIRO_API_KEY="your-key"'));
    console.log(chalk.gray('  2. Get a key from: https://kiro.aws.com/settings/api'));
  } else if (error.message.includes('rate limit')) {
    console.log('\n' + chalk.yellow('💡 Suggestion:'));
    console.log(chalk.gray('  1. Wait a few minutes before retrying'));
    console.log(chalk.gray('  2. Check your usage: kiro-cli usage'));
    console.log(chalk.gray('  3. Consider upgrading your plan'));
  } else if (error.message.includes('network') || error.message.includes('fetch')) {
    console.log('\n' + chalk.yellow('💡 Suggestion:'));
    console.log(chalk.gray('  1. Check your internet connection'));
    console.log(chalk.gray('  2. Try again in a few moments'));
    console.log(chalk.gray('  3. Check Kiro status: https://status.kiro.aws.com'));
  }
}

export function displayProgress(message, current, total) {
  const percentage = Math.round((current / total) * 100);
  const barLength = 30;
  const filledLength = Math.round((percentage / 100) * barLength);
  const bar = '█'.repeat(filledLength) + '░'.repeat(barLength - filledLength);
  
  process.stdout.clearLine();
  process.stdout.cursorTo(0);
  process.stdout.write(
    `${message} ${chalk.cyan(bar)} ${percentage}% (${current}/${total})`
  );
  
  if (current === total) {
    process.stdout.write('\n');
  }
}

export function displayTable(data, headers) {
  const table = new Table({
    head: headers.map(h => chalk.cyan(h)),
    style: {
      head: [],
      border: []
    }
  });

  data.forEach(row => {
    table.push(row);
  });

  console.log(table.toString());
}

export function displayList(items, title) {
  if (title) {
    console.log('\n' + chalk.bold(title));
    console.log(chalk.gray('─'.repeat(title.length)));
  }
  
  items.forEach((item, index) => {
    const number = chalk.gray(`${(index + 1).toString().padStart(2, ' ')}.`);
    console.log(`${number} ${item}`);
  });
}

export function displayCodeDiff(before, after, context = 3) {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  
  console.log('\n' + chalk.bold('Changes:'));
  console.log(chalk.gray('─'.repeat(50)));
  
  // Simple diff display (not a full diff algorithm)
  const maxLines = Math.max(beforeLines.length, afterLines.length);
  
  for (let i = 0; i < maxLines; i++) {
    const beforeLine = beforeLines[i] || '';
    const afterLine = afterLines[i] || '';
    
    if (beforeLine !== afterLine) {
      if (beforeLine && !afterLine) {
        console.log(chalk.red(`- ${beforeLine}`));
      } else if (!beforeLine && afterLine) {
        console.log(chalk.green(`+ ${afterLine}`));
      } else {
        console.log(chalk.red(`- ${beforeLine}`));
        console.log(chalk.green(`+ ${afterLine}`));
      }
    } else if (Math.abs(i - findChangedLine(beforeLines, afterLines, i)) <= context) {
      console.log(chalk.gray(`  ${beforeLine}`));
    }
  }
  
  console.log(chalk.gray('─'.repeat(50)));
}

function findChangedLine(beforeLines, afterLines, currentLine) {
  for (let i = 0; i < Math.max(beforeLines.length, afterLines.length); i++) {
    if (beforeLines[i] !== afterLines[i]) {
      return i;
    }
  }
  return -1;
}

export function displaySuccess(message) {
  console.log('\n' + chalk.green('✓') + ' ' + chalk.green.bold(message));
}

export function displayWarning(message) {
  console.log('\n' + chalk.yellow('⚠️') + ' ' + chalk.yellow.bold(message));
}

export function displayInfo(message) {
  console.log('\n' + chalk.blue('ℹ') + ' ' + chalk.blue(message));
}

export function displayBanner(text) {
  const width = 60;
  const padding = Math.floor((width - text.length) / 2);
  const line = '═'.repeat(width);
  
  console.log('\n' + chalk.cyan(line));
  console.log(chalk.cyan('║') + ' '.repeat(padding) + chalk.bold(text) + ' '.repeat(width - padding - text.length - 2) + chalk.cyan('║'));
  console.log(chalk.cyan(line) + '\n');
}

export function formatFileSize(bytes) {
  const sizes = ['B', 'KB', 'MB', 'GB'];
  if (bytes === 0) return '0 B';
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
}

export function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}

export function formatDate(date) {
  const d = new Date(date);
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
}