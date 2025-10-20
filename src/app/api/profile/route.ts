import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { db } from '@/lib/db';
import { users } from '@/lib/schema';
import { eq } from 'drizzle-orm';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';

const updateProfileSchema = z.object({
  name: z.string().min(2, "姓名至少需要2个字符"),
});

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1, '当前密码不能为空'),
  newPassword: z.string().min(6, '新密码至少需要6个字符'),
});

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session?.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    
    // Check if it's a password update or profile update
    if ('newPassword' in body) {
        // Handle password update
        const validation = updatePasswordSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json({ error: 'Invalid data', details: validation.error.flatten() }, { status: 400 });
        }
        const { currentPassword, newPassword } = validation.data;

        const user = await db.query.users.findFirst({
            where: eq(users.id, session.userId),
        });

        if (!user || !user.passwordHash) {
            return NextResponse.json({ error: '用户不存在' }, { status: 404 });
        }

        const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);

        if (!isPasswordValid) {
            return NextResponse.json({ error: { currentPassword: ['当前密码不正确'] } }, { status: 400 });
        }

        const newPasswordHash = await bcrypt.hash(newPassword, 10);
        
        await db.update(users)
            .set({ passwordHash: newPasswordHash, updatedAt: new Date() })
            .where(eq(users.id, session.userId));
        
        return NextResponse.json({ message: '密码更新成功' });
    } else {
        // Handle name update
        const validation = updateProfileSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json({ error: 'Invalid data', details: validation.error.flatten() }, { status: 400 });
        }
        const { name } = validation.data;
        
        const updatedUser = await db.update(users)
            .set({ name, updatedAt: new Date() })
            .where(eq(users.id, session.userId))
            .returning({ id: users.id, name: users.name, email: users.email, role: users.role });
        
        // Note: The session cookie itself is not updated here, but the new name will be reflected on next login.
        // For immediate update, we could re-issue the session cookie.
        
        return NextResponse.json(updatedUser[0]);
    }
  } catch (error) {
    console.error('Failed to update profile:', error);
    return NextResponse.json({ error: '更新失败，请稍后重试' }, { status: 500 });
  }
}
