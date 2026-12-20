import { CognitoJwtVerifier } from "aws-jwt-verify";
const {
  USER_POOL_ID: pool,
  CLIENT_ID: client,
  LOGIN_DOMAIN: domain,
} = process.env;
export const config = { pool, client, domain };
const verifier = CognitoJwtVerifier.create({
  userPoolId: pool,
  tokenUse: "access",
  clientId: client,
});
export async function authenticate(header) {
  if (!header?.startsWith("Bearer ")) return null;
  try {
    const claims = await verifier.verify(header.slice(7));
    return claims.sub;
  } catch {
    return null;
  }
}
