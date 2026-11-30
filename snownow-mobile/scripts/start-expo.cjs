const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const VIRTUAL_NAME_PATTERN =
  /vethernet|hyper-v|wsl|docker|vmware|virtualbox|vbox|bluetooth|loopback|tailscale|zerotier|vpn|tun|tap/i;

function isPrivateLanIp(ip) {
  return (
    ip.startsWith('192.168.') ||
    ip.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
}

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs || VIRTUAL_NAME_PATTERN.test(name)) continue;

    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // Link-local sense DHCP

      let score = 1;
      if (/wi-?fi|wlan|airport|en0/i.test(name)) score += 10;
      if (/ethernet/i.test(name)) score += 5;
      if (isPrivateLanIp(addr.address)) score += 3;

      candidates.push({ name, address: addr.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

function syncEnvApiUrl(ip) {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return false;

  const content = fs.readFileSync(envPath, 'utf8');
  const match = content.match(/^EXPO_PUBLIC_API_URL=(.*)$/m);
  if (!match) return false;

  const currentUrl = match[1].trim();
  let parsed;
  try {
    parsed = new URL(currentUrl);
  } catch {
    return false;
  }

  // Només actualitzem automàticament si apunta a una IP IPv4 privada local diferent de l'actual
  if (!isPrivateLanIp(parsed.hostname) || parsed.hostname === ip) {
    return false;
  }

  const nextUrl = `${parsed.protocol}//${ip}${parsed.port ? `:${parsed.port}` : ''}`;
  const updated = content.replace(/^EXPO_PUBLIC_API_URL=.*$/m, `EXPO_PUBLIC_API_URL=${nextUrl}`);
  fs.writeFileSync(envPath, updated, 'utf8');
  console.log(`Actualitzat EXPO_PUBLIC_API_URL a ${nextUrl} (dins de .env)`);
  return true;
}

const extraArgs = process.argv.slice(2);
const env = { ...process.env };
let envChanged = false;

if (!env.REACT_NATIVE_PACKAGER_HOSTNAME) {
  const detected = detectLanIp();
  if (detected) {
    env.REACT_NATIVE_PACKAGER_HOSTNAME = detected.address;
    console.log(`IP de xarxa detectada (${detected.name}): ${detected.address}`);
    envChanged = syncEnvApiUrl(detected.address);
  }
}

const expoArgs = ['start', ...extraArgs];
if (envChanged && !expoArgs.includes('--clear') && !expoArgs.includes('-c')) {
  expoArgs.push('--clear');
}

const expoCli = require.resolve('expo/bin/cli');
const child = spawn(process.execPath, [expoCli, ...expoArgs], {
  stdio: 'inherit',
  env,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
