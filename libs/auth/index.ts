import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';

export interface AuthenticatedUser {
  id: string;
  email: string;
  username: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export class JwtService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string | number = '1h'
  ) {
    if (!secret) throw new Error('JWT_SECRET environment variable is required');
  }

  sign(user: AuthenticatedUser): string {
    return jwt.sign(
      {
        email: user.email,
        username: user.username,
      },
      this.secret,
      {
        subject: user.id,
        expiresIn: this.expiresIn as SignOptions['expiresIn'],
      }
    );
  }

  verify(token: string): AuthenticatedUser {
    const payload = jwt.verify(token, this.secret) as JwtPayload;

    if (!payload.sub || typeof payload.email !== 'string' || typeof payload.username !== 'string') {
      throw new Error('Invalid token payload');
    }

    return {
      id: payload.sub,
      email: payload.email,
      username: payload.username,
    };
  }
}

export const createAuthenticateMiddleware =
  (jwtService: JwtService) =>
  (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authorization = req.headers.authorization;

    if (!authorization) {
      res.status(401).json({ error: 'Authorization header is required' });
      return;
    }

    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      res.status(401).json({ error: 'Authorization header must use the Bearer scheme' });
      return;
    }

    try {
      req.user = jwtService.verify(token);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
