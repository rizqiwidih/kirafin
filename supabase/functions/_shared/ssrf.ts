const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isPrivateOrReservedIp(ip: string): boolean {
  const lower = ip.trim().toLowerCase();
  if (!lower) return true;

  if (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd')
  ) {
    return true;
  }

  const ipv4Match = IPV4_PATTERN.exec(lower);
  if (!ipv4Match) {
    return false;
  }

  const o1 = Number.parseInt(ipv4Match[1] ?? '255', 10);
  const o2 = Number.parseInt(ipv4Match[2] ?? '255', 10);
  const o3 = Number.parseInt(ipv4Match[3] ?? '255', 10);
  const o4 = Number.parseInt(ipv4Match[4] ?? '255', 10);
  if ([o1, o2, o3, o4].some((o) => Number.isNaN(o) || o < 0 || o > 255)) {
    return true;
  }

  if (o1 === 0 || o1 === 10 || o1 === 127) return true;
  if (o1 === 169 && o2 === 254) return true;
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  if (o1 === 192 && o2 === 168) return true;
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;
  if (o1 >= 224) return true;

  return false;
}

function isLocalhostName(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
}

interface DenoRuntimeLike {
  readonly env?: { readonly get: (key: string) => string | undefined };
  readonly resolveDns?: (hostname: string, recordType: 'A' | 'AAAA') => Promise<string[]>;
}

export async function assertSafeUpstreamBaseUrl(rawUrl: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Malformed base_url.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credentials embedded inside base_url are forbidden.');
  }

  const denoRuntime = (globalThis as { Deno?: DenoRuntimeLike }).Deno;
  const allowLocalhost =
    denoRuntime?.env?.get('AI_PROXY_ALLOW_LOCALHOST') === 'true' ||
    (typeof process !== 'undefined' && process.env.AI_PROXY_ALLOW_LOCALHOST === 'true');
  const hostname = parsed.hostname.toLowerCase();

  if (parsed.protocol === 'http:') {
    if (!allowLocalhost || !isLocalhostName(hostname)) {
      throw new Error('Only HTTPS upstream base_url values are permitted.');
    }
  } else if (parsed.protocol !== 'https:') {
    throw new Error('Unsupported base_url protocol.');
  }

  if (!allowLocalhost && (isLocalhostName(hostname) || isPrivateOrReservedIp(hostname))) {
    throw new Error('Private or loopback IP targets are blocked by SSRF policy.');
  }

  if (hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    if (!allowLocalhost) {
      throw new Error('Internal hostnames are blocked by SSRF policy.');
    }
  }

  // Resolve DNS records to block rebinding attacks targeting private/metadata IPs.
  if (
    typeof denoRuntime?.resolveDns === 'function' &&
    !IPV4_PATTERN.test(hostname) &&
    !isLocalhostName(hostname)
  ) {
    for (const recordType of ['A', 'AAAA'] as const) {
      try {
        const ips = await denoRuntime.resolveDns(hostname, recordType);
        for (const ip of ips) {
          if (isPrivateOrReservedIp(ip)) {
            throw new Error('Upstream hostname resolves to a private or reserved IP address.');
          }
        }
      } catch (err) {
        if (
          (err instanceof Error && err.message.includes('SSRF')) ||
          (err instanceof Error && err.message.includes('private'))
        ) {
          throw err;
        }
      }
    }
  }

  return parsed.toString().replace(/\/+$/, '');
}
