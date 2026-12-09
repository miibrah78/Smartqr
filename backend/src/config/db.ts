import mongoose from 'mongoose';
import { env } from './env';
import { AuditLog, Booking, Clinic, Doctor, Patient, PushSubscription, QueueSession } from '../models';

export async function connectDb(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 15000 });
  // Make sure every unique / partial index exists BEFORE we accept traffic.
  await Promise.all([Doctor, Clinic, Patient, QueueSession, Booking, AuditLog, PushSubscription].map((m) => m.init()));
  console.log(`[db] connected to MongoDB (${mongoose.connection.name})`);
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
