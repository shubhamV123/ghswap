#!/usr/bin/env node

import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import * as readline from "readline";

interface Account {
  name: string;
  gitName: string;
  gitEmail: string;
  sshKey: string;
  ghToken?: string;
}

interface Config {
  accounts: Account[];
  directoryMappings: { [path: string]: string };
  defaultAccount?: string;
}

const CONFIG_PATH = path.join(os.homedir(), ".ghswitcher.json");
const SSH_CONFIG_PATH = path.join(os.homedir(), ".ssh", "config");

class GitHubSwitcher {
  private config: Config;

  constructor() {
    this.config = this.loadConfig();
  }

  private loadConfig(): Config {
    if (!fs.existsSync(CONFIG_PATH)) {
      console.log("⚠️  Config file not found. Creating template...");
      const template: Config = {
        accounts: [
          {
            name: "personal",
            gitName: "Your Name",
            gitEmail: "personal@example.com",
            sshKey: "~/.ssh/id_rsa_personal",
            ghToken: "ghp_xxxxxxxxxxxxx", // optional
          },
          {
            name: "client1",
            gitName: "Client Name",
            gitEmail: "you@client1.com",
            sshKey: "~/.ssh/id_rsa_client1",
          },
        ],
        directoryMappings: {
          "~/projects/personal": "personal",
          "~/projects/client1": "client1",
        },
        defaultAccount: "personal",
      };
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(template, null, 2));
      console.log(`✅ Template created at ${CONFIG_PATH}`);
      console.log("📝 Please edit it with your account details and run again.");
      process.exit(0);
    }
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
  }

  private expandPath(p: string): string {
    if (p.startsWith("~")) {
      return path.join(os.homedir(), p.slice(1));
    }
    return path.resolve(p);
  }

  private getCurrentDirectory(): string {
    return process.cwd();
  }

  private findAccountForDirectory(dir: string): string | null {
    const expandedDir = this.expandPath(dir);

    for (const [mappedPath, accountName] of Object.entries(
      this.config.directoryMappings
    )) {
      const expandedMappedPath = this.expandPath(mappedPath);
      if (expandedDir.startsWith(expandedMappedPath)) {
        return accountName;
      }
    }
    return null;
  }

  private getAccount(name: string): Account | undefined {
    return this.config.accounts.find((acc) => acc.name === name);
  }

  private isGitRepository(): boolean {
    try {
      execSync("git rev-parse --git-dir", { stdio: "pipe" });
      return true;
    } catch {
      return false;
    }
  }

  async switchAccount(
    accountName: string,
    scope: "global" | "local" = "global"
  ): Promise<void> {
    const account = this.getAccount(accountName);
    if (!account) {
      console.error(`❌ Account '${accountName}' not found in config.`);
      return;
    }

    console.log(`\n🔄 Switching to account: ${account.name}`);

    // 1. Switch Git Config
    try {
      // If local scope requested but not in a git repo, fall back to global
      let actualScope = scope;
      if (scope === "local" && !this.isGitRepository()) {
        console.log("ℹ️  Not in a git repository, using global scope");
        actualScope = "global";
      }

      const scopeFlag = actualScope === "global" ? "--global" : "--local";
      execSync(`git config ${scopeFlag} user.name "${account.gitName}"`, {
        stdio: "pipe",
      });
      execSync(`git config ${scopeFlag} user.email "${account.gitEmail}"`, {
        stdio: "pipe",
      });
      console.log(`✅ Git config updated (${actualScope})`);
    } catch (error) {
      console.error("❌ Failed to update git config");
    }

    // 2. Switch SSH Key
    try {
      const sshKeyPath = this.expandPath(account.sshKey);
      if (!fs.existsSync(sshKeyPath)) {
        console.warn(`⚠️  SSH key not found: ${sshKeyPath}`);
      } else {
        // Clear existing SSH identities and add the new one
        execSync("ssh-add -D 2>/dev/null || true", { stdio: "pipe" });
        execSync(`ssh-add ${sshKeyPath}`, { stdio: "inherit" });
        console.log("✅ SSH key updated");
      }
    } catch (error) {
      console.error("❌ Failed to update SSH key");
    }

    // 3. Switch GitHub CLI (if token provided)
    if (account.ghToken) {
      try {
        execSync(`echo ${account.ghToken} | gh auth login --with-token`, {
          stdio: "pipe",
        });
        console.log("✅ GitHub CLI authenticated");
      } catch (error) {
        console.warn(
          "⚠️  Failed to authenticate GitHub CLI (is it installed?)"
        );
      }
    }

    console.log(`\n✨ Switched to ${account.name} (${account.gitEmail})\n`);
  }

  async autoSwitch(): Promise<void> {
    const currentDir = this.getCurrentDirectory();
    const accountName = this.findAccountForDirectory(currentDir);

    if (accountName) {
      console.log(`🔍 Detected directory mapping: ${accountName}`);
      await this.switchAccount(accountName, "local");
    } else if (this.config.defaultAccount) {
      console.log(
        `ℹ️  No directory mapping found, using default: ${this.config.defaultAccount}`
      );
      await this.switchAccount(this.config.defaultAccount, "global");
    } else {
      console.log("ℹ️  No directory mapping found for current location");
      console.log('💡 Run "ghswitch" to manually select an account');
      console.log(
        '💡 Or set a default account in ~/.ghswitcher.json: "defaultAccount": "personal"'
      );
    }
  }

  async interactiveSwitch(): Promise<void> {
    console.log("\n📋 Available accounts:\n");
    this.config.accounts.forEach((acc, idx) => {
      console.log(`  ${idx + 1}. ${acc.name} (${acc.gitEmail})`);
    });

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question("\nSelect account (number or name): ", async (answer) => {
      rl.close();

      const num = parseInt(answer);
      let accountName: string;

      if (!isNaN(num) && num > 0 && num <= this.config.accounts.length) {
        accountName = this.config.accounts[num - 1].name;
      } else {
        accountName = answer.trim();
      }

      await this.switchAccount(accountName);
    });
  }

  listAccounts(): void {
    console.log("\n📋 Configured accounts:\n");
    this.config.accounts.forEach((acc) => {
      const isDefault = acc.name === this.config.defaultAccount;
      console.log(`  • ${acc.name}${isDefault ? " (default)" : ""}`);
      console.log(`    Name:  ${acc.gitName}`);
      console.log(`    Email: ${acc.gitEmail}`);
      console.log(`    SSH:   ${acc.sshKey}`);
      console.log();
    });

    console.log("📁 Directory mappings:\n");
    Object.entries(this.config.directoryMappings).forEach(([dir, account]) => {
      console.log(`  ${dir} → ${account}`);
    });

    if (this.config.defaultAccount) {
      console.log(`\n🎯 Default account: ${this.config.defaultAccount}`);
      console.log("   (Used when no directory mapping matches)");
    } else {
      console.log("\n💡 Tip: Set a default account in ~/.ghswitcher.json:");
      console.log('   "defaultAccount": "personal"');
    }
    console.log();
  }

  setupShellHook(): void {
    const shellRcFile = process.env.SHELL?.includes("zsh")
      ? ".zshrc"
      : ".bashrc";
    const rcPath = path.join(os.homedir(), shellRcFile);

    const hookCode = `
# GitHub Account Switcher - Auto-switch on directory change
ghswitch_auto() {
  ghswitch auto 2>/dev/null
}

# Hook into directory changes
autoload -U add-zsh-hook 2>/dev/null || true
add-zsh-hook chpwd ghswitch_auto 2>/dev/null || PROMPT_COMMAND="ghswitch_auto; $PROMPT_COMMAND"
`;

    console.log(
      `\n📝 To enable auto-switching on directory change, add this to your ${shellRcFile}:\n`
    );
    console.log(hookCode);
    console.log(
      `\nOr run: echo '${hookCode.replace(/\n/g, "\\n")}' >> ~/${shellRcFile}`
    );
  }

  generateSSHConfig(): void {
    const sshDir = path.join(os.homedir(), ".ssh");
    const sshConfigPath = path.join(sshDir, "config");

    // Ensure .ssh directory exists
    if (!fs.existsSync(sshDir)) {
      fs.mkdirSync(sshDir, { mode: 0o700 });
    }

    // Read existing config
    let existingConfig = "";
    let existingLines: string[] = [];
    if (fs.existsSync(sshConfigPath)) {
      existingConfig = fs.readFileSync(sshConfigPath, "utf-8");
      existingLines = existingConfig.split("\n");
    }

    // Remove old ghswitcher managed blocks
    const startMarker = "# BEGIN GHSWITCHER MANAGED BLOCK";
    const endMarker = "# END GHSWITCHER MANAGED BLOCK";

    let filteredLines: string[] = [];
    let inManagedBlock = false;

    for (const line of existingLines) {
      if (line.trim() === startMarker) {
        inManagedBlock = true;
        continue;
      }
      if (line.trim() === endMarker) {
        inManagedBlock = false;
        continue;
      }
      if (!inManagedBlock) {
        filteredLines.push(line);
      }
    }

    // Generate new SSH config blocks
    const sshBlocks: string[] = [startMarker];

    this.config.accounts.forEach((account) => {
      const sshKeyPath = this.expandPath(account.sshKey);
      const hostAlias = `github.com-${account.name}`;

      sshBlocks.push("");
      sshBlocks.push(`Host ${hostAlias}`);
      sshBlocks.push("  HostName github.com");
      sshBlocks.push("  User git");
      sshBlocks.push(`  IdentityFile ${sshKeyPath}`);
      sshBlocks.push("  IdentitiesOnly yes");
    });

    sshBlocks.push("");
    sshBlocks.push(endMarker);

    // Combine: existing config + new managed block
    const newConfig = [...filteredLines, "", ...sshBlocks, ""].join("\n");

    // Backup existing config
    if (fs.existsSync(sshConfigPath)) {
      const backupPath = `${sshConfigPath}.backup.${Date.now()}`;
      fs.copyFileSync(sshConfigPath, backupPath);
      console.log(`📦 Backed up existing config to: ${backupPath}`);
    }

    // Write new config
    fs.writeFileSync(sshConfigPath, newConfig, { mode: 0o600 });
    console.log(`✅ SSH config updated: ${sshConfigPath}\n`);

    // Show usage examples
    console.log("🎯 Clone repositories using these host aliases:\n");
    this.config.accounts.forEach((account) => {
      const hostAlias = `github.com-${account.name}`;
      console.log(`  ${account.name}:`);
      console.log(`    git clone git@${hostAlias}:username/repo.git`);
    });
    console.log("");
  }

  initSSHKeys(): void {
    console.log("🔑 Checking SSH keys...\n");

    let missingKeys: string[] = [];

    this.config.accounts.forEach((account) => {
      const sshKeyPath = this.expandPath(account.sshKey);
      const pubKeyPath = `${sshKeyPath}.pub`;

      if (!fs.existsSync(sshKeyPath)) {
        missingKeys.push(account.name);
        console.log(`❌ ${account.name}: Key not found at ${sshKeyPath}`);
      } else if (!fs.existsSync(pubKeyPath)) {
        console.log(
          `⚠️  ${account.name}: Private key exists but public key missing`
        );
      } else {
        console.log(`✅ ${account.name}: Keys found`);
      }
    });

    if (missingKeys.length > 0) {
      console.log("\n📝 Generate missing keys with:\n");
      missingKeys.forEach((accountName) => {
        const account = this.getAccount(accountName);
        if (account) {
          const keyPath = this.expandPath(account.sshKey);
          console.log(
            `ssh-keygen -t ed25519 -C "${account.gitEmail}" -f ${keyPath}`
          );
        }
      });
      console.log("\nThen add the public keys to GitHub:");
      missingKeys.forEach((accountName) => {
        const account = this.getAccount(accountName);
        if (account) {
          const keyPath = this.expandPath(account.sshKey);
          console.log(`cat ${keyPath}.pub`);
        }
      });
    }
    console.log("");
  }

  async addAccount(): Promise<void> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const question = (prompt: string): Promise<string> => {
      return new Promise((resolve) => {
        rl.question(prompt, (answer) => {
          resolve(answer.trim());
        });
      });
    };

    console.log("\n🎉 Add New GitHub Account\n");

    try {
      // Collect account info
      const accountName = await question(
        'Account name (e.g., "claude", "client1"): '
      );

      if (!accountName || this.getAccount(accountName)) {
        console.log("❌ Account name is required and must be unique.");
        rl.close();
        return;
      }

      const gitName = await question('Git username (e.g., "John Doe"): ');
      const gitEmail = await question('Git email (e.g., "you@claude.ai"): ');
      const githubUsername = await question(
        'GitHub username (e.g., "johndoe"): '
      );
      const projectPath = await question(
        'Project directory path (e.g., "~/projects/claude"): '
      );

      if (!gitName || !gitEmail || !githubUsername) {
        console.log("❌ All fields are required.");
        rl.close();
        return;
      }

      rl.close();

      console.log("\n🔧 Setting up account...\n");

      // 1. Generate SSH key
      const sshKeyPath = path.join(
        os.homedir(),
        ".ssh",
        `id_rsa_${accountName}`
      );
      console.log(`🔑 Generating SSH key at ${sshKeyPath}...`);

      try {
        execSync(
          `ssh-keygen -t ed25519 -C "${gitEmail}" -f ${sshKeyPath} -N ""`,
          { stdio: "pipe" }
        );
        console.log("✅ SSH key generated");
      } catch (error) {
        console.error("❌ Failed to generate SSH key");
        return;
      }

      // 2. Add to config
      const newAccount: Account = {
        name: accountName,
        gitName: gitName,
        gitEmail: gitEmail,
        sshKey: `~/.ssh/id_rsa_${accountName}`,
      };

      this.config.accounts.push(newAccount);

      // Set as default if it's the first account
      if (this.config.accounts.length === 1 || !this.config.defaultAccount) {
        this.config.defaultAccount = accountName;
        console.log(`✅ Set as default account`);
      }

      // 3. Add directory mapping if provided
      if (projectPath) {
        this.config.directoryMappings[projectPath] = accountName;
      }

      // 4. Save config
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(this.config, null, 2));
      console.log("✅ Added to config");

      // 5. Update SSH config
      this.generateSSHConfig();

      // 6. Display public key
      console.log("\n📋 Copy this SSH public key to GitHub:\n");
      console.log("━".repeat(60));
      const pubKey = fs.readFileSync(`${sshKeyPath}.pub`, "utf-8");
      console.log(pubKey);
      console.log("━".repeat(60));

      console.log("\n📝 Next steps:");
      console.log(`1. Go to: https://github.com/settings/ssh/new`);
      console.log(`2. Title: "${accountName} - ${os.hostname()}"`);
      console.log(`3. Paste the key above`);
      console.log(`4. Click "Add SSH key"`);

      console.log("\n✨ Test the connection:");
      console.log(`   ssh -T git@github.com-${accountName}`);

      console.log("\n🚀 Clone repositories using:");
      console.log(
        `   git clone git@github.com-${accountName}:${githubUsername}/repo.git`
      );

      if (projectPath) {
        console.log(`\n📁 Auto-switch enabled for: ${projectPath}`);
        console.log(`   Just cd into that directory and run: ghswitch auto`);
      }

      console.log("\n🎯 Switch to this account:");
      console.log(`   ghswitch ${accountName}\n`);

      // Copy to clipboard if possible (macOS)
      try {
        execSync("command -v pbcopy", { stdio: "pipe" });
        execSync(`echo "${pubKey}" | pbcopy`);
        console.log("📋 Public key copied to clipboard!\n");
      } catch {
        // pbcopy not available, skip
      }
    } catch (error) {
      console.error("❌ Error adding account:", error);
      rl.close();
    }
  }
}

// CLI Entry Point
const args = process.argv.slice(2);
const switcher = new GitHubSwitcher();

if (args.length === 0) {
  switcher.interactiveSwitch();
} else {
  const command = args[0];

  switch (command) {
    case "auto":
      switcher.autoSwitch();
      break;
    case "list":
    case "ls":
      switcher.listAccounts();
      break;
    case "setup":
      switcher.setupShellHook();
      break;
    case "ssh-config":
      switcher.generateSSHConfig();
      break;
    case "ssh-init":
      switcher.initSSHKeys();
      break;
    case "add":
      switcher.addAccount();
      break;
    case "help":
    case "--help":
    case "-h":
      console.log(`
GitHub Account Switcher

Usage:
  ghswitch                    Interactive account selection
  ghswitch <account>          Switch to specific account
  ghswitch add                Add new account (fully automated)
  ghswitch auto               Auto-detect based on current directory
  ghswitch list               List all configured accounts
  ghswitch setup              Show shell hook setup instructions
  ghswitch ssh-config         Generate SSH config automatically
  ghswitch ssh-init           Check SSH keys and show generation commands
  ghswitch help               Show this help message
  ghswitch --version          Show version number

Examples:
  ghswitch add                Add a new GitHub account (interactive)
  ghswitch client1            Switch to client1 account
  ghswitch                    Show menu to select account
  ghswitch ssh-config         Auto-generate ~/.ssh/config entries
      `);
      break;
    case "--version":
    case "-v":
    case "version":
      console.log("ghswitcher v1.0.0");
      break;
    default:
      switcher.switchAccount(command);
  }
}
