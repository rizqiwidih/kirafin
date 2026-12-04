const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

type Ipv4 = [number, number, number, number];
type Ipv6 = [number, number, number, number, number, number, number, number];

function parseIpv4(ip: string): Ipv4 | null {
  const match = IPV4_PATTERN.exec(ip);
  if (!match) return null;
  const [o1, o2, o3, o4] = match.slice(1).map((part) => Number.parseInt(part, 10));
  if ([o1, o2, o3, o4].some((octet) => octet === undefined || octet > 255)) return null;
  return [o1 as number, o2 as number, o3 as number, o4 as number];
}

// Returns eight 16-bit groups, expanding `::` and an embedded dotted IPv4 tail.
function parseIpv6(input: string): Ipv6 | null {
  const ip = input.split('%')[0] ?? '';
  if (!ip.includes(':')) return null;

  let normalized = ip;
  if (normalized.includes('.')) {
    const lastColon = normalized.lastIndexOf(':');
    const embedded = parseIpv4(normalized.slice(lastColon + 1));
    if (!embedded) return null;
    const hi = ((embedded[0] << 8) | embedded[1]).toString(16);
    const lo = ((embedded[2] << 8) | embedded[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (missing < 0) return null;
  if (halves.length === 1 && missing !== 0) return null;

  const groups = [...head, ...(halves.length === 2 ? Array<string>(missing).fill('0') : []), ...tail];
  if (groups.length !== 8) return null;

  const parsed: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
    parsed.push(Number.parseInt(group, 16));
  }
  return parsed as Ipv6;
}

function embeddedIpv4(groups: Ipv6): Ipv4 {
  return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff];
}

function isPrivateOrReservedIpv4([o1, o2, o3]: Ipv4): boolean {
  if (o1 === 0 || o1 === 10 || o1 === 127) return true;
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;
  if (o1 === 169 && o2 === 254) return true;
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  if (
    o1 === 192 &&
    ((o2 === 0 && (o3 === 0 || o3 === 2)) || o2 === 168 || (o2 === 88 && o3 === 99))
  ) {
    return true;
  }
  if (o1 === 198 && (o2 === 18 || o2 === 19 || (o2 === 51 && o3 === 100))) return true;
  if (o1 === 203 && o2 === 0 && o3 === 113) return true;
  return o1 >= 224;
}

function isPrivateOrReservedIpv6(groups: Ipv6): boolean {
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  if (groups.every((group) => group === 0)) return true;

  // ::/96 (IPv4-compatible, includes ::1) and ::ffff:0:0/96 (IPv4-mapped).
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && (g5 === 0 || g5 === 0xffff)) {
    if (g5 === 0 && g6 === 0 && g7 <= 1) return true;
    return isPrivateOrReservedIpv4(embeddedIpv4(groups));
  }
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((g0 & 0xffc0) === 0xfec0) return true; // fec0::/10 site local (deprecated)
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // 2001:db8::/32 documentation
  if (g0 === 0x2002) return isPrivateOrReservedIpv4(embeddedIpv4(groups)); // 6to4
  if (g0 === 0x0064 && g1 === 0xff9b) {
    return isPrivateOrReservedIpv4(embeddedIpv4(groups)); // 64:ff9b::/96 NAT64
  }
  return false;
}

function stripBrackets(hostname: string): string {
  return hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const literal = stripBrackets(ip.trim().toLowerCase());
  if (!literal) return true;

  const ipv4 = parseIpv4(literal);
  if (ipv4) return isPrivateOrReservedIpv4(ipv4);
  const ipv6 = parseIpv6(literal);
  if (ipv6) return isPrivateOrReservedIpv6(ipv6);
  return false;
}

function isLocalhostName(hostname: string): boolean {
  const h = stripBrackets(hostname.trim().toLowerCase());
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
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

  const runtime = globalThis as unknown as { Deno?: DenoRuntimeLike | undefined };
  const denoRuntime = runtime.Deno;
  const allowLocalhost =
    denoRuntime?.env?.get('AI_PROXY_ALLOW_LOCALHOST') === 'true' ||
    (typeof process !== 'undefined' && process.env.AI_PROXY_ALLOW_LOCALHOST === 'true');
  const hostname = parsed.hostname.toLowerCase();
  const ipLiteral = stripBrackets(hostname);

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
  // Resolution failures are fatal: an unverifiable hostname must never be trusted.
  if (
    typeof denoRuntime?.resolveDns === 'function' &&
    parseIpv4(ipLiteral) === null &&
    parseIpv6(ipLiteral) === null &&
    !isLocalhostName(hostname)
  ) {
    let resolvedAny = false;
    for (const recordType of ['A', 'AAAA'] as const) {
      let ips: string[];
      try {
        ips = await denoRuntime.resolveDns(hostname, recordType);
      } catch (err) {
        // A missing record type is not an error; any other failure is.
        if (err instanceof Error && err.name === 'NotFound') continue;
        throw new Error('Upstream hostname resolution failed; refusing request (SSRF fail-closed).');
      }
      resolvedAny = resolvedAny || ips.length > 0;
      for (const ip of ips) {
        if (isPrivateOrReservedIp(ip)) {
          throw new Error('Upstream hostname resolves to a private or reserved IP address.');
        }
      }
    }
    if (!resolvedAny) {
      throw new Error('Upstream hostname did not resolve; refusing request (SSRF fail-closed).');
    }
  }

  return parsed.toString().replace(/\/+$/, '');
}
