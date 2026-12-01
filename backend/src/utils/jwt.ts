import jwt from 'jsonwebtoken';
import { JwtPayload, AuthUser } from '../types';

const SECRET = process.env.JWT_SECRET!;
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

export function signToken(user: Pick<AuthUser, 'id'>): string {
  if (!SECRET) throw new Error('JWT_SECRET is not configured');
  const payload: JwtPayload = {
    sub: user.id,
  };
  return jwt.sign(payload, SECRET, { expiresIn: EXPIRES_IN } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  if (!SECRET) throw new Error('JWT_SECRET is not configured');
  return jwt.verify(token, SECRET) as JwtPayload;
}

export function decodeToken(token: string): JwtPayload | null {
  try {
    return jwt.decode(token) as JwtPayload;
  } catch {
    return null;
  }
}

// Refresh token (longer expiry, stored separately if needed)
export function signRefreshToken(userId: string): string {
  if (!SECRET) throw new Error('JWT_SECRET is not configured');
  return jwt.sign({ sub: userId, type: 'refresh' }, SECRET, { expiresIn: '30d' } as jwt.SignOptions);
}
