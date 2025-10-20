"use client"

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSession } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const profileSchema = z.object({
  name: z.string().min(2, '姓名至少需要2个字符'),
  email: z.string().email(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const passwordSchema = z.object({
    currentPassword: z.string().min(1, '当前密码不能为空'),
    newPassword: z.string().min(6, '新密码至少需要6个字符'),
    confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword'],
});

type PasswordFormValues = z.infer<typeof passwordSchema>;

export default function ProfilePage() {
  const { session, isLoading: isSessionLoading } = useSession();
  const { toast } = useToast();
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
        name: session?.name || '',
        email: session?.email || '',
    }
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    }
  });

  async function onProfileSubmit(data: ProfileFormValues) {
    setIsSavingProfile(true);
    try {
        const response = await fetch('/api/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: data.name }),
        });
        if (!response.ok) throw new Error('保存失败');
        toast({ title: '成功', description: '您的个人资料已更新。' });
        // Optionally, force a session refresh
        window.location.reload();
    } catch (error) {
        toast({ variant: 'destructive', title: '错误', description: '无法更新您的个人资料。' });
    } finally {
        setIsSavingProfile(false);
    }
  }

  async function onPasswordSubmit(data: PasswordFormValues) {
    setIsSavingPassword(true);
    passwordForm.clearErrors();
    try {
        const response = await fetch('/api/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPassword: data.currentPassword, newPassword: data.newPassword }),
        });

        const result = await response.json();

        if (!response.ok) {
            if (response.status === 400 && result.error?.currentPassword) {
                 passwordForm.setError('currentPassword', { message: result.error.currentPassword[0] });
            } else {
                throw new Error(result.error || '更新失败');
            }
            return;
        }

        toast({ title: '成功', description: '您的密码已更新。' });
        passwordForm.reset();
    } catch (error: any) {
        toast({ variant: 'destructive', title: '错误', description: error.message || '无法更新您的密码。' });
    } finally {
        setIsSavingPassword(false);
    }
  }

  if (isSessionLoading) {
      return (
          <div className="space-y-6">
              <Skeleton className="h-8 w-48" />
              <Card>
                  <CardHeader><Skeleton className="h-6 w-32" /></CardHeader>
                  <CardContent className="space-y-4">
                      <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
                      <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
                      <Skeleton className="h-10 w-24" />
                  </CardContent>
              </Card>
               <Card>
                  <CardHeader><Skeleton className="h-6 w-32" /></CardHeader>
                  <CardContent className="space-y-4">
                      <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
                      <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
                      <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
                      <Skeleton className="h-10 w-24" />
                  </CardContent>
              </Card>
          </div>
      )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-headline">个人资料</h1>
        <p className="text-muted-foreground">管理您的账户信息和密码。</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基本信息</CardTitle>
          <CardDescription>更新您的姓名和邮箱地址。</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4 max-w-lg">
            <div className="space-y-2">
              <Label htmlFor="name">姓名</Label>
              <Input id="name" {...profileForm.register('name')} />
              {profileForm.formState.errors.name && <p className="text-sm text-destructive">{profileForm.formState.errors.name.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">邮箱</Label>
              <Input id="email" type="email" {...profileForm.register('email')} disabled />
            </div>
            <Button type="submit" disabled={isSavingProfile}>
              {isSavingProfile && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              保存更改
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>修改密码</CardTitle>
          <CardDescription>为了安全起见，请定期更换您的密码。</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4 max-w-lg">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">当前密码</Label>
              <Input id="currentPassword" type="password" {...passwordForm.register('currentPassword')} />
              {passwordForm.formState.errors.currentPassword && <p className="text-sm text-destructive">{passwordForm.formState.errors.currentPassword.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">新密码</Label>
              <Input id="newPassword" type="password" {...passwordForm.register('newPassword')} />
              {passwordForm.formState.errors.newPassword && <p className="text-sm text-destructive">{passwordForm.formState.errors.newPassword.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">确认新密码</Label>
              <Input id="confirmPassword" type="password" {...passwordForm.register('confirmPassword')} />
              {passwordForm.formState.errors.confirmPassword && <p className="text-sm text-destructive">{passwordForm.formState.errors.confirmPassword.message}</p>}
            </div>
            <Button type="submit" disabled={isSavingPassword}>
              {isSavingPassword && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              更新密码
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
