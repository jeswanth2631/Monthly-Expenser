import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';
import { ensureUserCategories } from '../server/finance-engine.ts';

export type UserProfile = typeof profiles.$inferSelect;

export interface AuthRequest extends Request {
  profile?: UserProfile;
}

export function sanitizeProfile(profile: UserProfile) {
  return {
    id: profile.id,
    uid: profile.uid,
    email: profile.email,
    fullName: profile.fullName,
    avatarUrl: profile.avatarUrl,
    authProvider: profile.authProvider,
    currency: profile.currency,
    dateFormat: profile.dateFormat,
    theme: profile.theme,
    plan: profile.plan,
    notifyBudget80: profile.notifyBudget80,
    notifyBudget90: profile.notifyBudget90,
    notifyBudget100: profile.notifyBudget100,
    notifyRecurring: profile.notifyRecurring,
    notifyGoalMilestones: profile.notifyGoalMilestones,
    notifyMonthlySummary: profile.notifyMonthlySummary,
    createdAt: profile.createdAt,
  };
}

async function upsertGoogleProfile(
  uid: string,
  email: string,
  fullName: string,
  avatarUrl?: string | null
): Promise<UserProfile> {
  try {
    const existingByUid = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, uid))
      .limit(1);

    if (existingByUid.length > 0) {
      return existingByUid[0];
    }

    // Check if an email account already exists with this email and link it safely
    const normalizedEmail = email.toLowerCase().trim();
    const existingByEmail = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    if (existingByEmail.length > 0) {
      const updated = await db
        .update(profiles)
        .set({
          avatarUrl: avatarUrl ?? existingByEmail[0].avatarUrl,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName: fullName || normalizedEmail.split('@')[0],
        avatarUrl: avatarUrl ?? null,
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email: normalizedEmail,
          avatarUrl: avatarUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = inserted[0];
    await ensureUserCategories(user.id);
    return user;
  } catch (error) {
    console.error('Failed to sync Google user profile:', error);
    throw new Error('Authentication profile sync failed.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  try {
    // Path 1: SpendWise email/password signed session token
    if (token.startsWith('sw.')) {
      const payload = verifySessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
        return;
      }

      const rows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.uid, payload.uid))
        .limit(1);

      if (rows.length === 0) {
        res.status(401).json({ error: 'Account not found. Please sign in again.' });
        return;
      }

      req.profile = rows[0];
      next();
      return;
    }

    // Path 2: Firebase Google Sign-In ID Token
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@spendwise.local`;
    const fullName = decoded.name || email.split('@')[0];
    const profile = await upsertGoogleProfile(decoded.uid, email, fullName, decoded.picture);
    req.profile = profile;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};
