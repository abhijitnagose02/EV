import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export type AuthRole = 'COMPANY_MANAGER' | 'DRIVER';

export interface AuthContext {
  userId: string;
  companyId: string;
  role: AuthRole;
  driverId?: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export function signAuthToken(ctx: AuthContext): string {
  return jwt.sign(ctx, JWT_SECRET, { expiresIn: '12h' });
}

export function requireRole(...allowed: AuthRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    try {
      const decoded = jwt.verify(header.slice(7), JWT_SECRET) as AuthContext;
      if (!allowed.includes(decoded.role)) {
        return res.status(403).json({ error: 'Forbidden for role' });
      }
      // Strictly enforce tenant isolation from verified JWT
      req.auth = decoded;
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}
