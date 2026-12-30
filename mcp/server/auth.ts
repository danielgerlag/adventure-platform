import { createRemoteJWKSet, jwtVerify } from 'jose';

function https(value: string | undefined) {
  if (!value || new URL(value).protocol !== 'https:') throw new Error('Hosted mode requires HTTPS origin, issuer and JWKS URLs.');
  return value;
}

export function configuration(env: NodeJS.ProcessEnv) {
  const { WAYFARER_ORIGIN, WAYFARER_ISSUER, WAYFARER_JWKS } = env;
  if (!WAYFARER_ORIGIN && !WAYFARER_ISSUER && !WAYFARER_JWKS) return;
  const origin = new URL(https(WAYFARER_ORIGIN)).origin;
  const issuer = https(WAYFARER_ISSUER);
  const keys = createRemoteJWKSet(new URL(https(WAYFARER_JWKS)));
  return {
    origin, issuer,
    async verify(token: string) {
      const { payload } = await jwtVerify(token, keys, {
        issuer, audience: origin + '/mcp', requiredClaims: ['sub', 'exp'], algorithms: ['RS256', 'ES256'],
      });
      if (!payload.sub || typeof payload.scope !== 'string' || !payload.scope.split(' ').includes('wayfarer'))
        throw new Error('Missing identity or scope');
      return JSON.stringify([issuer, payload.sub]);
    },
  };
}
