import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { users } from '@/lib/schema';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { createSession } from '@/lib/session';
import { sql } from 'drizzle-orm';

const signupSchema = z.object({
  name: z.string().min(2, "姓名至少需要2个字符"),
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少需要6个字符"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const validation = signupSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: validation.error.flatten().fieldErrors }, { status: 400 });
    }
    
    const { name, email, password } = validation.data;

    const existingUser = await db.query.users.findFirst({
        where: (users, { eq }) => eq(users.email, email),
    });

    if (existingUser) {
      return NextResponse.json({ error: { email: ['该邮箱已被注册'] } }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    
    // Check if this is the first user. If so, make them an admin.
    const userCountResult = await db.select({ count: sql<number>`count(*)` }).from(users);
    const userCount = Number(userCountResult[0].count);
    const role = userCount === 0 ? 'admin' : 'user';

    const newUser = await db.insert(users).values({
        name,
        email,
        passwordHash,
        role,
    }).returning({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
    });

    const user = newUser[0];

    await createSession(user.id, user.email, user.name, user.role);

    return NextResponse.json({ id: user.id, name: user.name, email: user.email, role: user.role }, { status: 201 });

  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: { form: ['注册失败，请稍后重试'] } }, { status: 500 });
  }
}
