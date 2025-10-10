# Publishing Guide for ghswitcher

This guide will walk you through publishing `ghswitcher` to npm.

## Prerequisites

1. **npm account**: Create one at [npmjs.com](https://www.npmjs.com/signup) if you don't have one
2. **Verify package name availability**: Check if `ghswitcher` is available at https://www.npmjs.com/package/ghswitcher
   - If taken, update the `name` field in `package.json`

## One-Time Setup

### 1. Login to npm

```bash
npm login
```

Enter your npm credentials when prompted.

### 2. Verify login

```bash
npm whoami
```

This should display your npm username.

## Publishing Steps

### 1. Update Version (if needed)

For subsequent releases, update the version in `package.json`:

```bash
# Patch release (1.0.0 -> 1.0.1)
npm version patch

# Minor release (1.0.0 -> 1.1.0)
npm version minor

# Major release (1.0.0 -> 2.0.0)
npm version major
```

This automatically creates a git tag and updates package.json.

### 2. Verify Package Contents

Check what will be published:

```bash
npm pack --dry-run
```

Expected files:
- ✅ dist/ (compiled JavaScript)
- ✅ LICENSE
- ✅ Readme.md
- ✅ package.json
- ❌ CLAUDE.md (excluded)
- ❌ .cursorrules (excluded)
- ❌ index.ts (source - excluded)
- ❌ node_modules (excluded)

### 3. Build the Package

```bash
npm run build
```

This runs automatically via `prepublishOnly` hook, but it's good to verify.

### 4. Test Locally (Optional but Recommended)

Test the package installation locally:

```bash
# Create a test directory
mkdir -p /tmp/test-ghswitcher
cd /tmp/test-ghswitcher

# Install from local package
npm install /Users/shubhamverma/ghswitcher

# Test the command
npx ghswitch --version
```

### 5. Publish to npm

**For first-time publication:**

```bash
npm publish
```

**For subsequent releases:**

```bash
npm publish
```

**For beta/alpha releases:**

```bash
npm publish --tag beta
npm publish --tag alpha
```

### 6. Verify Publication

Check your package page:
```
https://www.npmjs.com/package/ghswitcher
```

Test installation:
```bash
npm install -g ghswitcher
ghswitch --version
```

## Post-Publication

### 1. Tag the Release on GitHub

```bash
git add .
git commit -m "Release v1.0.0"
git tag v1.0.0
git push origin main --tags
```

### 2. Create GitHub Release

1. Go to: https://github.com/shubhamV123/ghswitcher/releases/new
2. Select the tag you just created
3. Add release notes
4. Publish release

## Updating the Package

When you make changes:

1. Make your changes to the code
2. Update version: `npm version patch` (or minor/major)
3. Build: `npm run build`
4. Publish: `npm publish`
5. Push to GitHub: `git push origin main --tags`

## Package Structure

```
ghswitcher/
├── dist/              # Compiled output (published to npm)
├── index.ts           # Source code (not published)
├── package.json       # Package metadata
├── tsconfig.json      # TypeScript config (not published)
├── LICENSE            # MIT License (published)
├── Readme.md          # Documentation (published)
├── .gitignore         # Git ignore (excludes AI files)
├── .npmignore         # npm ignore (excludes source & AI files)
├── .gitattributes     # Git attributes
└── CLAUDE.md          # AI context (NOT published to npm)
```

## Security Best Practices

1. **Never publish**:
   - Secrets or API keys
   - `.env` files
   - Personal configuration files
   - AI-generated context files (CLAUDE.md, .cursorrules, etc.)

2. **Always review** before publishing:
   ```bash
   npm pack --dry-run
   ```

3. **Use `.npmignore`** to control what gets published

## Troubleshooting

### "Package name already exists"

If `ghswitcher` is taken, either:
1. Use a scoped package: `@yourusername/ghswitcher`
2. Choose a different name

Update `package.json`:
```json
{
  "name": "@yourusername/ghswitcher"
}
```

### "You must verify your email"

1. Check your npm account email
2. Verify your email address
3. Try publishing again

### "You do not have permission to publish"

Make sure you're logged in to the correct npm account:
```bash
npm whoami
npm logout
npm login
```

### Build fails

1. Clean and rebuild:
   ```bash
   npm run clean
   npm install
   npm run build
   ```

## Useful Commands

```bash
# Check package info
npm view ghswitcher

# Check package versions
npm view ghswitcher versions

# Unpublish a version (within 72 hours)
npm unpublish ghswitcher@1.0.0

# Deprecate a version
npm deprecate ghswitcher@1.0.0 "Use version 1.0.1 instead"

# Update package README without version bump
npm publish --dry-run  # Verify first
npm version patch      # Must bump version to update README
npm publish
```

## Version Guidelines

Follow [Semantic Versioning](https://semver.org/):

- **MAJOR** (1.0.0 → 2.0.0): Breaking changes
- **MINOR** (1.0.0 → 1.1.0): New features, backwards compatible
- **PATCH** (1.0.0 → 1.0.1): Bug fixes, backwards compatible

## Getting Help

- npm documentation: https://docs.npmjs.com/
- Report issues: https://github.com/shubhamV123/ghswitcher/issues
