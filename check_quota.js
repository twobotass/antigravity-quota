#!/usr/bin/env node
/**
 * Antigravity Quota Checker
 * 
 * Checks Google Antigravity (Cloud Code Assist) API quota status.
 * Automatically refreshes expired OAuth tokens.
 * 
 * Usage: node check_quota.js [--json] [--threshold=0.2]
 * 
 * Repository: https://github.com/twobotass/antigravity-quota
 * License: MIT
 */

const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');

// Find auth-profiles.json in standard OpenClaw locations
function findAuthProfiles() {
  const locations = [
    process.env.OPENCLAW_AUTH_PROFILES,
    path.join(os.homedir(), '.openclaw/agents/main/agent/auth-profiles.json'),
    path.join(os.homedir(), '.openclaw/auth-profiles.json'),
  ].filter(Boolean);

  for (const loc of locations) {
    if (fs.existsSync(loc)) {
      return loc;
    }
  }
  return null;
}

const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');
const threshold = parseFloat(args.find(a => a.startsWith('--threshold='))?.split('=')[1] || '0');

// OAuth constants (official Antigravity extension credentials)
const CLIENT_ID = Buffer.from(
  'MTA3MTAwNjA2MDU5MS10bWhzc2luMmgyMWxjcmUyMzV2dG9sb2poNGc0MDNlcC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbQ==',
  'base64'
).toString();
const CLIENT_SECRET = Buffer.from(
  'R09DU1BYLUs1OEZXUjQ4NkxkTEoxbUxCOHNYQzR6NnFEQWY=',
  'base64'
).toString();
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

async function refreshAccessToken(refreshToken) {
  return new Promise((resolve, reject) => {
    const postData = new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    }).toString();

    const url = new URL(TOKEN_URL);
    const options = {
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          const json = JSON.parse(data);
          resolve({
            access: json.access_token,
            expires: Date.now() + (json.expires_in * 1000) - (5 * 60 * 1000)
          });
        } else {
          reject(new Error(`Token refresh failed: ${data}`));
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function fetchQuota(token) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({});
    const options = {
      hostname: 'cloudcode-pa.googleapis.com',
      path: '/v1internal:retrieveUserQuota',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'antigravity/1.15.8',
        'X-Goog-Api-Client': 'google-cloud-sdk vscode_cloudshelleditor/0.1',
        'Client-Metadata': JSON.stringify({
          ideName: "antigravity",
          extensionName: "antigravity",
          locale: "en"
        })
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`Quota API error ${res.statusCode}: ${data}`));
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function main() {
  const authPath = findAuthProfiles();
  
  if (!authPath) {
    console.error('❌ Could not find auth-profiles.json');
    console.error('   Set OPENCLAW_AUTH_PROFILES or ensure OpenClaw is installed.');
    process.exit(1);
  }

  try {
    const profiles = JSON.parse(fs.readFileSync(authPath, 'utf8'));
    const profileKey = Object.keys(profiles.profiles || {}).find(k => 
      k.startsWith('google-antigravity:')
    );
    
    if (!profileKey) {
      console.error('❌ No google-antigravity profile found.');
      console.error('   Run OpenClaw onboarding to connect Antigravity.');
      process.exit(1);
    }

    const antigravity = profiles.profiles[profileKey];

    if (!antigravity?.access) {
      console.error('❌ No access token in profile.');
      process.exit(1);
    }

    let token = antigravity.access;
    const now = Date.now();

    // Refresh if expired or expiring within 1 minute
    if (antigravity.expires && now >= antigravity.expires - 60000) {
      if (!jsonOutput) console.error('🔄 Access token expired, refreshing...');
      
      if (!antigravity.refresh) {
        console.error('❌ No refresh token available. Re-authenticate with Antigravity.');
        process.exit(1);
      }

      try {
        const refreshed = await refreshAccessToken(antigravity.refresh);
        token = refreshed.access;
        
        // Save refreshed token
        profiles.profiles[profileKey].access = refreshed.access;
        profiles.profiles[profileKey].expires = refreshed.expires;
        fs.writeFileSync(authPath, JSON.stringify(profiles, null, 2));
        
        if (!jsonOutput) console.error('✅ Token refreshed successfully!\n');
      } catch (err) {
        console.error(`❌ Token refresh failed: ${err.message}`);
        process.exit(1);
      }
    }

    const json = await fetchQuota(token);

    if (jsonOutput) {
      console.log(JSON.stringify(json, null, 2));
      return;
    }

    console.log('\n📊 ANTIGRAVITY QUOTA STATUS');
    console.log('─'.repeat(50));
    
    let lowQuotaModels = [];

    json.buckets.forEach(b => {
      const pct = (b.remainingFraction * 100).toFixed(0);
      const isLow = b.remainingFraction <= threshold;
      const status = b.remainingFraction > 0.3 ? '🟢' : (b.remainingFraction > 0.1 ? '🟡' : '🔴');
      
      // Format reset time
      let resetStr = 'N/A';
      if (b.resetTime) {
        const reset = new Date(b.resetTime);
        resetStr = reset.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
      }
      
      console.log(`${status} ${b.modelId.padEnd(28)} ${pct.padStart(3)}%  (Reset: ${resetStr})`);
      
      if (isLow && b.modelId.includes('pro')) {
        lowQuotaModels.push(`${b.modelId} (${pct}%)`);
      }
    });

    if (threshold > 0 && lowQuotaModels.length > 0) {
      console.log(`\n⚠️  Low quota: ${lowQuotaModels.join(', ')}`);
    }

  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();
