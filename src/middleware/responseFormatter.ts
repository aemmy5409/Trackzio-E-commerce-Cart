import { Request, Response, NextFunction } from 'express';

declare global {
  namespace Express {
    interface Response {
      sendSuccess(data: unknown, message?: string, statusCode?: number): void;
      sendError(statusCode: number, message: string, errors?: unknown): void;
    }
  }
}

export default function responseFormatter(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.sendSuccess = function (data: unknown, message = 'Success', statusCode = 200): void {
    this.status(statusCode).json({ statusCode, message, data });
  };

  res.sendError = function (statusCode: number, message: string, errors?: unknown): void {
    this.status(statusCode).json({
      statusCode,
      message,
      data: errors !== undefined ? { errors } : null,
    });
  };

  next();
}
