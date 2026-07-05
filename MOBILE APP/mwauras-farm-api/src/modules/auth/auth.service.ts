import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { users, type User } from '../../db/schema';
import { Unauthorized } from '../../shared/errors/AppError';
import { verifyPassword } from '../../shared/utils/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../shared/utils/jwt';
import type { Role } from '../../config/constants';
import type { LoginInput, RefreshInput } from './auth.schema';

/** Public user shape (never leaks the password hash). */
export type SafeUser = Omit<User, 'passwordHash'>;

export interface AuthResult {
  token: string;
  refreshToken: string;
  user: SafeUser;
}

function sanitize(user: User): SafeUser {
  const { passwordHash: _omit, ...safe } = user;
  return safe;
}

function issueTokens(user: User): AuthResult {
  return {
    token: signAccessToken({ sub: user.id, role: user.role as Role, name: user.name }),
    refreshToken: signRefreshToken({ sub: user.id }),
    user: sanitize(user),
  };
}

async function findActiveUserById(id: string): Promise<User> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user || !user.active) throw Unauthorized('Account not found or inactive');
  return user;
}

export const authService = {
  async login({ email, password }: LoginInput): Promise<AuthResult> {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    // Constant-ish path: still run compare against a dummy when missing is overkill
    // here; a generic message avoids leaking which part failed.
    if (!user || !user.active) throw Unauthorized('Invalid email or password');
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) throw Unauthorized('Invalid email or password');
    return issueTokens(user);
  },

  async refresh({ refreshToken }: RefreshInput): Promise<AuthResult> {
    let sub: string;
    try {
      sub = verifyRefreshToken(refreshToken).sub;
    } catch {
      throw Unauthorized('Invalid or expired refresh token');
    }
    const user = await findActiveUserById(sub);
    return issueTokens(user);
  },
};
