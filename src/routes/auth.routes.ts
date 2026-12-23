import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticate } from "../middleware/auth";
import { authRateLimiter } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import { logActivity } from "../utils/audit";
import { randomToken, sha256 } from "../utils/crypto";
import { AppError } from "../utils/errors";
import { sendMail } from "../utils/mailer";
import { sendSuccess } from "../utils/response";

const router = Router();

function signAccessToken(user: { id: number; email: string; roleSlug: string }) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.roleSlug }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

function signRefreshToken(user: { id: number; email: string; roleSlug: string }) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.roleSlug }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  "/login",
  authRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await prisma.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    if (!user || !user.isActive) {
      throw AppError.unauthorized("Invalid email or password");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw AppError.unauthorized("Invalid email or password");
    }

    const accessToken = signAccessToken({ id: user.id, email: user.email, roleSlug: user.role.slug });
    const refreshToken = signRefreshToken({ id: user.id, email: user.email, roleSlug: user.role.slug });

    await prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: sha256(refreshToken),
        userAgent: req.headers["user-agent"]?.slice(0, 490),
        ipAddress: req.ip,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logActivity({
      userId: user.id,
      action: "login",
      module: "auth",
      summary: `User ${user.email} signed in`,
      ipAddress: req.ip,
    });

    res.cookie("access_token", accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60 * 1000,
    });

    sendSuccess(res, {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        role: { id: user.role.id, name: user.role.name, slug: user.role.slug },
        permissions: user.role.permissions.map((rp) => rp.permission.key),
      },
    });
  })
);

router.post(
  "/refresh",
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const refreshToken = req.body?.refreshToken as string | undefined;
    if (!refreshToken) throw AppError.badRequest("Refresh token is required");

    const session = await prisma.session.findFirst({
      where: { refreshTokenHash: sha256(refreshToken), expiresAt: { gt: new Date() } },
      include: { user: { include: { role: true } } },
    });
    if (!session || !session.user.isActive || session.user.deletedAt) {
      throw AppError.unauthorized("Invalid or expired refresh session");
    }

    const accessToken = signAccessToken({
      id: session.user.id,
      email: session.user.email,
      roleSlug: session.user.role.slug,
    });
    sendSuccess(res, { accessToken });
  })
);

router.post(
  "/logout",
  authenticate,
  asyncHandler(async (req, res) => {
    const refreshToken = req.body?.refreshToken as string | undefined;
    if (refreshToken) {
      await prisma.session.deleteMany({ where: { refreshTokenHash: sha256(refreshToken) } });
    }
    res.clearCookie("access_token");
    await logActivity({
      userId: req.user?.id,
      action: "logout",
      module: "auth",
      summary: `User ${req.user?.email} signed out`,
      ipAddress: req.ip,
    });
    sendSuccess(res, { loggedOut: true });
  })
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    sendSuccess(res, req.user);
  })
);

router.post(
  "/change-password",
  authenticate,
  validate({
    body: z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8),
    }),
  }),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw AppError.notFound("User not found");
    const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!ok) throw AppError.badRequest("Current password is incorrect");

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await prisma.session.deleteMany({ where: { userId: user.id } });

    sendSuccess(res, { updated: true }, 200, "Password updated successfully");
  })
);

router.post(
  "/forgot-password",
  authRateLimiter,
  validate({ body: z.object({ email: z.string().email() }) }),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findFirst({
      where: { email: req.body.email.toLowerCase(), isActive: true, deletedAt: null },
    });
    if (user) {
      const token = randomToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      const resetUrl = `${env.ADMIN_URL}/reset-password?token=${token}`;
      await sendMail({
        to: user.email,
        subject: "Bulganins UAE CMS — Password Reset Request",
        html: `<p>Hello ${user.name},</p><p>Use this link within 1 hour to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
      });
    }
    sendSuccess(res, { requested: true }, 200, "If that email exists, a reset link has been sent.");
  })
);

router.post(
  "/reset-password",
  authRateLimiter,
  validate({
    body: z.object({
      token: z.string().min(10),
      newPassword: z.string().min(8),
    }),
  }),
  asyncHandler(async (req, res) => {
    const record = await prisma.passwordResetToken.findFirst({
      where: {
        tokenHash: sha256(req.body.token),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!record) throw AppError.badRequest("Invalid or expired reset token");

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);

    sendSuccess(res, { reset: true }, 200, "Password reset successfully");
  })
);

export default router;
