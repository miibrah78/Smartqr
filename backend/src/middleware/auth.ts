import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { Clinic, ClinicDoc, Doctor, DoctorDoc } from '../models';
import { ApiError } from '../utils/ApiError';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      doctor?: DoctorDoc;
      clinic?: ClinicDoc;
    }
  }
}

export interface JwtPayload {
  sub: string;
  role: 'doctor';
}

export function signToken(doctorMongoId: string): string {
  const payload: JwtPayload = { sub: doctorMongoId, role: 'doctor' };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || decoded.role !== 'doctor' || typeof decoded.sub !== 'string') {
    throw new Error('Invalid token payload');
  }
  return decoded as JwtPayload;
}

/** Protects doctor-only routes. Loads the doctor and their clinic so handlers never trust ids from the client. */
export async function requireDoctor(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new ApiError(401, 'Please log in to continue');

    let payload: JwtPayload;
    try {
      payload = verifyToken(token);
    } catch {
      throw new ApiError(401, 'Your session has expired. Please log in again');
    }
    if (!Types.ObjectId.isValid(payload.sub)) throw new ApiError(401, 'Invalid session');

    const doctor = await Doctor.findById(payload.sub);
    if (!doctor) throw new ApiError(401, 'Account not found');
    const clinic = await Clinic.findOne({ doctorId: doctor._id });
    if (!clinic) throw new ApiError(409, 'Clinic profile missing for this account');

    req.doctor = doctor;
    req.clinic = clinic;
    next();
  } catch (err) {
    next(err);
  }
}
