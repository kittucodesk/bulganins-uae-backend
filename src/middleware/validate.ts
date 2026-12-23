import type { Request, Response, NextFunction } from "express";
import type { AnyZodObject } from "zod";
import { AppError } from "../utils/errors";

export function validate(schema: {
  body?: AnyZodObject;
  query?: AnyZodObject;
  params?: AnyZodObject;
}) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (schema.body) {
      const result = schema.body.safeParse(req.body);
      if (!result.success) {
        return next(AppError.badRequest("Validation failed", result.error.flatten().fieldErrors));
      }
      req.body = result.data;
    }
    if (schema.query) {
      const result = schema.query.safeParse(req.query);
      if (!result.success) {
        return next(AppError.badRequest("Invalid query parameters", result.error.flatten().fieldErrors));
      }
      req.query = result.data as any;
    }
    if (schema.params) {
      const result = schema.params.safeParse(req.params);
      if (!result.success) {
        return next(AppError.badRequest("Invalid route parameters", result.error.flatten().fieldErrors));
      }
      req.params = result.data as any;
    }
    next();
  };
}
