import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";

interface JwtPayload {
  sub: number;
  email: string;
  role: string;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.access_token) {
      token = req.cookies.access_token;
    }

    if (!token) {
      return next(AppError.unauthorized("Missing authentication token"));
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as unknown as JwtPayload;
    const user = await prisma.user.findFirst({
      where: { id: decoded.sub, isActive: true, deletedAt: null },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user) {
      return next(AppError.unauthorized("User account not found or deactivated"));
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      roleId: user.roleId,
      roleSlug: user.role.slug,
      roleName: user.role.name,
      permissions: user.role.permissions.map((rp) => rp.permission.key),
    };

    next();
  } catch {
    next(AppError.unauthorized("Invalid or expired token"));
  }
}

export function requirePermission(permissionKey: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    if (req.user.roleSlug === "super-admin" || req.user.permissions.includes("*")) {
      return next();
    }
    if (!req.user.permissions.includes(permissionKey)) {
      return next(AppError.forbidden(`Missing required permission: ${permissionKey}`));
    }
    next();
  };
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    if (req.user.roleSlug === "super-admin" || allowedRoles.includes(req.user.roleSlug)) {
      return next();
    }
    next(AppError.forbidden("Your role does not have access to this resource"));
  };
}
