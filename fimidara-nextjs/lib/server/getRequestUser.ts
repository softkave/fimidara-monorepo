import { auth } from "@/auth";
import { FimidaraEndpoints, User } from "fimidara-private-js-sdk";
import { NextRequest } from "next/server";
import { isFimidaraEndpointError } from "../api/fimidaraEndpointUtils.ts";
import { systemConstants } from "../definitions/system.ts";
import { IOAuthUser, kUserConstants } from "../definitions/user.ts";
import { isJwtExpired } from "../utils/jwt.ts";

async function getUserFromToken(jwtToken: string): Promise<User | null> {
  if (isJwtExpired(jwtToken)) {
    return null;
  }

  const endpoints = new FimidaraEndpoints({
    serverURL: systemConstants.serverAddr,
  });

  try {
    const res = await endpoints.users.getUserData({ authToken: jwtToken });
    return res.user;
  } catch (error) {
    if (
      isFimidaraEndpointError(error) &&
      (error.statusCode === 401 ||
        error.statusCode === 403 ||
        error.errors.some(
          (item) => item.action === "loginAgain" || item.action === "logout",
        ))
    ) {
      return null;
    }
    throw error;
  }
}

/**
 * Resolves the signed-in Fimidara user for a route handler.
 * Password logins without "remember me" only keep the JWT in memory, so the
 * client sends it as a bearer token.
 */
export async function getRequestUser(req: NextRequest): Promise<User | null> {
  const authorization = req.headers.get("authorization");
  if (authorization) {
    const bearer = /^Bearer\s+(\S+)$/i.exec(authorization)?.[1];
    return bearer ? await getUserFromToken(bearer) : null;
  }

  const cookieToken = req.cookies.get(
    kUserConstants.httpOnlyJWTCookieName,
  )?.value;
  if (cookieToken) {
    const user = await getUserFromToken(cookieToken);
    if (user) {
      return user;
    }
  }

  const session = await auth();
  return (session?.user as IOAuthUser | undefined)?.user ?? null;
}
