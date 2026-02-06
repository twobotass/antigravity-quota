# Antigravity Quota Checker

Check your [Google Antigravity](https://cloud.google.com/products/gemini/code-assist) (Cloud Code Assist) API quota status directly from the terminal.

## Features

- 📊 Display quota for all models (Claude, Gemini, GPT)
- 🔄 **Auto-refresh** expired OAuth tokens
- 🎨 Color-coded status (🟢 >30%, 🟡 10-30%, 🔴 <10%)
- 📋 JSON output for scripting
- ⚠️ Low quota alerts with threshold

## Installation

```bash
# Download the script
curl -o check_quota.js https://raw.githubusercontent.com/twobotass/antigravity-quota/main/check_quota.js
chmod +x check_quota.js

# Or clone the repo
git clone https://github.com/twobotass/antigravity-quota.git
```

## Requirements

- Node.js 18+
- [OpenClaw](https://github.com/openclaw/openclaw) with Antigravity provider configured

## Usage

```bash
# Basic usage
node check_quota.js

# JSON output (for scripting)
node check_quota.js --json

# Alert when models fall below threshold
node check_quota.js --threshold=0.2
```

## Example Output

```
📊 ANTIGRAVITY QUOTA STATUS
──────────────────────────────────────────────────
🟢 claude-opus-4-5-thinking     100%  (Reset: 16:52)
🟢 claude-sonnet-4-5            100%  (Reset: 16:52)
🟢 gemini-3-pro-high             85%  (Reset: 11:06)
🟡 gemini-3-flash                25%  (Reset: 12:22)
🔴 gemini-3-pro-low               5%  (Reset: 11:06)
```

## Token Refresh

The script automatically refreshes expired OAuth tokens using the refresh token stored in your OpenClaw auth profiles. No manual re-authentication needed!

## Environment Variables

- `OPENCLAW_AUTH_PROFILES` - Custom path to auth-profiles.json (optional)

## License

MIT

## Author

[@twobotass](https://github.com/twobotass) 🤖🍑
