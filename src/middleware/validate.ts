import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { Request, Response, NextFunction } from 'express';

type ClassConstructor<T> = new (...args: unknown[]) => T;

function flattenErrors(errors: ValidationError[]): string[] {
  return errors.flatMap(e => Object.values(e.constraints ?? {}));
}

export function validateDto<T extends object>(DtoClass: ClassConstructor<T>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const instance = plainToInstance(DtoClass, req.body, {
      excludeExtraneousValues: true,
    });
    const errors = await validate(instance as object, { whitelist: true });
    if (errors.length > 0) {
      res.sendError(400, 'Validation failed', flattenErrors(errors));
      return;
    }
    req.body = instance;
    next();
  };
}
