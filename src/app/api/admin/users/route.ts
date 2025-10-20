import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { db } from '@/lib/db';
import { users } from '@/lib/schema';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as bcrypt from 'bcryptjs';

const userUpdateSchema = z.object({
    name: z.string().min(2, "姓名至少需要2个字符").optional(),
    email: z.string().email("请输入有效的邮箱地址").optional(),
    role: z.enum(['admin', 'user']).optional(),
    password: z.string().min(6, "密码至少需要6个字符").optional().or(z.literal('')),
});

const userCreateSchema = z.object({
  name: z.string().min(2, "姓名至少需要2个字符"),
  email: z.string().email("请输入有效的邮箱地址"),
  role: z.enum(['admin', 'user']),
  password: z.string().min(6, "密码至少需要6个字符"),
});

// GET all users (admin only)
export async function GET(req: NextRequest) {
    const session = await getSession();
    if (session?.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    try {
        const allUsers = await db.query.users.findMany({
            columns: {
                id: true,
                name: true,
                email: true,
                role: true,
                createdAt: true,
            },
            orderBy: (users, { desc }) => [desc(users.createdAt)],
        });
        return NextResponse.json(allUsers);
    } catch (error) {
        console.error('Failed to fetch users:', error);
        return NextResponse.json({ error: '获取用户失败' }, { status: 500 });
    }
}

// POST to create a user (admin only)
export async function POST(req: NextRequest) {
    const session = await getSession();
    if (session?.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    try {
        const body = await req.json();
        const validation = userCreateSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json({ error: 'Invalid data', details: validation.error.flatten() }, { status: 400 });
        }
        
        const { name, email, password, role } = validation.data;

        const existingUser = await db.query.users.findFirst({
            where: (users, { eq }) => eq(users.email, email),
        });

        if (existingUser) {
            return NextResponse.json({ error: { email: ['该邮箱已被注册'] } }, { status: 409 });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        
        const newUserResult = await db.insert(users).values({
            name,
            email,
            passwordHash,
            role,
        }).returning({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
            createdAt: users.createdAt,
        });

        return NextResponse.json(newUserResult[0], { status: 201 });

    } catch (error) {
        console.error('Admin create user error:', error);
        return NextResponse.json({ error: { form: ['创建用户失败，请稍后重试'] } }, { status: 500 });
    }
}


// PUT to update a user (admin only)
export async function PUT(req: NextRequest) {
    const session = await getSession();
    if (session?.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    try {
        const { id, ...data } = await req.json();
        if (!id) {
            return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
        }

        const validation = userUpdateSchema.safeParse(data);
        if (!validation.success) {
            return NextResponse.json({ error: 'Invalid data', details: validation.error.flatten() }, { status: 400 });
        }

        const { name, email, role, password } = validation.data;

        const updateData: { name?: string; email?: string; role?: 'admin' | 'user'; passwordHash?: string; updatedAt: Date } = {
             updatedAt: new Date() 
        };
        if (name) updateData.name = name;
        if (email) {
            const existingUser = await db.query.users.findFirst({
                where: (users, { eq, and, ne }) => and(eq(users.email, email), ne(users.id, id)),
            });
            if (existingUser) {
                return NextResponse.json({ error: { email: ['该邮箱已被其他用户使用'] } }, { status: 409 });
            }
            updateData.email = email;
        }
        if (role) updateData.role = role;
        if (password) {
            updateData.passwordHash = await bcrypt.hash(password, 10);
        }

        const updatedUser = await db.update(users)
            .set(updateData)
            .where(eq(users.id, id))
            .returning({
                id: users.id,
                name: users.name,
                email: users.email,
                role: users.role,
                createdAt: users.createdAt,
            });

        if (updatedUser.length === 0) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        return NextResponse.json(updatedUser[0]);
    } catch (error) {
        console.error('Failed to update user:', error);
        return NextResponse.json({ error: '更新用户失败' }, { status: 500 });
    }
}


// DELETE a user (admin only)
export async function DELETE(req: NextRequest) {
    const session = await getSession();
    if (session?.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
        return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    // Prevent admin from deleting themselves
    if (id === session.userId) {
        return NextResponse.json({ error: '无法删除自己的账户' }, { status: 400 });
    }

    try {
        const deletedUser = await db.delete(users)
            .where(eq(users.id, id))
            .returning();

        if (deletedUser.length === 0) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, id });
    } catch (error) {
        console.error('Failed to delete user:', error);
        return NextResponse.json({ error: '删除用户失败' }, { status: 500 });
    }
}
