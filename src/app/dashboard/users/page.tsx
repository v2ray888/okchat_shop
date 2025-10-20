"use client"

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/hooks/use-session";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { MoreHorizontal, PlusCircle, Edit, Trash2, Shield, User, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


type User = {
    id: string;
    name: string | null;
    email: string;
    role: 'admin' | 'user';
    createdAt: string;
}

const userFormSchema = z.object({
    id: z.string().optional(),
    name: z.string().min(2, "姓名至少需要2个字符"),
    email: z.string().email("请输入有效的邮箱地址"),
    role: z.enum(['admin', 'user']),
    password: z.string().min(6, "密码至少需要6个字符").optional().or(z.literal('')),
});

type UserFormValues = z.infer<typeof userFormSchema>;


export default function UsersPage() {
    const { session, isLoading: isSessionLoading } = useSession();
    const router = useRouter();
    const { toast } = useToast();
    const [users, setUsers] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<User | null>(null);

    const form = useForm<UserFormValues>({
        resolver: zodResolver(userFormSchema),
    });

    useEffect(() => {
        if (!isSessionLoading && session?.role !== 'admin') {
            toast({ variant: 'destructive', title: '无权访问', description: '您没有权限访问此页面。' });
            router.push('/dashboard');
        }
    }, [session, isSessionLoading, router, toast]);

    useEffect(() => {
        if (session?.role === 'admin') {
            fetchUsers();
        }
    }, [session]);
    
    async function fetchUsers() {
        setIsLoading(true);
        try {
            const response = await fetch('/api/admin/users');
            if (!response.ok) throw new Error('获取用户失败');
            const data = await response.json();
            setUsers(data);
        } catch (error) {
            toast({ variant: 'destructive', title: '错误', description: '无法加载用户列表。' });
        } finally {
            setIsLoading(false);
        }
    }
    
    const openModal = (user: User | null = null) => {
        setEditingUser(user);
        form.reset(); // Clear previous errors
        if (user) {
             form.reset({
                id: user.id,
                name: user.name || '',
                email: user.email,
                role: user.role,
                password: '',
             });
        } else {
            form.reset({ name: '', email: '', role: 'user', password: '' });
        }
        setIsModalOpen(true);
    };

    const handleFormSubmit = async (data: UserFormValues) => {
        setIsSaving(true);
        const isEditing = !!editingUser;
        const url = '/api/admin/users';
        const method = isEditing ? 'PUT' : 'POST';
        
        let payload: any = { ...data };
        
        if (isEditing) {
            // If password is not provided on edit, don't send it
            if (!data.password) {
                delete payload.password;
            }
        } else {
            // Password is required for new users
            if (!data.password) {
                form.setError('password', { message: '创建新用户时密码不能为空' });
                setIsSaving(false);
                return;
            }
        }

        try {
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const result = await response.json();

            if (!response.ok) {
                 if (result.error?.email) {
                    form.setError('email', { message: result.error.email[0] });
                 } else {
                    throw new Error(result.error?.form?.[0] || '操作失败');
                 }
                 return; // Stop execution on error
            }

            toast({ title: '成功', description: `用户已${isEditing ? '更新' : '创建'}。` });
            setIsModalOpen(false);

            if (isEditing) {
                setUsers(prevUsers => prevUsers.map(u => u.id === result.id ? result : u));
                // If admin edits their own role, a reload is safest
                if (session?.userId === result.id && session?.role !== result.role) {
                    window.location.reload();
                }
            } else {
                setUsers(prevUsers => [result, ...prevUsers]);
            }

        } catch (error: any) {
            toast({ variant: 'destructive', title: '错误', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };
    
    const handleDeleteUser = async (userId: string) => {
        try {
            const response = await fetch(`/api/admin/users?id=${userId}`, { method: 'DELETE' });
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.error || '删除失败');
            }
            toast({ title: '成功', description: '用户已删除。' });
            setUsers(users.filter(u => u.id !== userId));
        } catch (error: any) {
             toast({ variant: 'destructive', title: '错误', description: error.message });
        }
    }

    if (session?.role !== 'admin') {
        return (
            <div className="flex items-center justify-center h-full">
                <p className="text-muted-foreground">正在重定向...</p>
            </div>
        );
    }
    
    return (
        <>
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold font-headline">用户管理</h1>
                        <p className="text-muted-foreground">管理系统中的所有用户和他们的权限。</p>
                    </div>
                     <Button onClick={() => openModal()}>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        添加用户
                    </Button>
                </div>
                <Card>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>姓名</TableHead>
                                    <TableHead>邮箱</TableHead>
                                    <TableHead>角色</TableHead>
                                    <TableHead>注册时间</TableHead>
                                    <TableHead><span className="sr-only">操作</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                               {isLoading ? (
                                   Array.from({ length: 5 }).map((_, i) => (
                                        <TableRow key={i}>
                                           <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                                           <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                                           <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                                           <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                                           <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                                        </TableRow>
                                   ))
                               ) : users.length > 0 ? users.map(user => (
                                    <TableRow key={user.id}>
                                        <TableCell className="font-medium">{user.name}</TableCell>
                                        <TableCell>{user.email}</TableCell>
                                        <TableCell>
                                            <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                                                {user.role === 'admin' ? <Shield className="mr-1 h-3 w-3" /> : <User className="mr-1 h-3 w-3" />}
                                                {user.role === 'admin' ? '管理员' : '用户'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>{new Date(user.createdAt).toLocaleDateString()}</TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" className="h-8 w-8 p-0">
                                                        <span className="sr-only">打开菜单</span>
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>操作</DropdownMenuLabel>
                                                    <DropdownMenuItem onClick={() => openModal(user)}>
                                                        <Edit className="mr-2 h-4 w-4" />
                                                        编辑
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                     <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem
                                                                onSelect={(e) => e.preventDefault()}
                                                                className="text-destructive focus:text-destructive focus:bg-destructive/10"
                                                                disabled={user.id === session?.userId}
                                                            >
                                                                <Trash2 className="mr-2 h-4 w-4" />
                                                                删除
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>确认删除？</AlertDialogTitle>
                                                                <AlertDialogDescription>
                                                                    此操作无法撤销。您确定要永久删除用户 <strong>{user.name}</strong> 吗？
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>取消</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleDeleteUser(user.id)} className="bg-destructive hover:bg-destructive/90">删除</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-24 text-center">暂无用户。</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-md">
                     <DialogHeader>
                        <DialogTitle>{editingUser ? '编辑用户' : '添加新用户'}</DialogTitle>
                        <DialogDescription>
                            {editingUser ? `更新 ${editingUser.name} 的信息。` : '创建一个新的用户账户。'}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">姓名</Label>
                            <Input id="name" {...form.register('name')} />
                            {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="email">邮箱</Label>
                            <Input id="email" type="email" {...form.register('email')} />
                            {form.formState.errors.email && <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>}
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="role">角色</Label>
                             <Controller
                                name="role"
                                control={form.control}
                                render={({ field }) => (
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <SelectTrigger id="role">
                                            <SelectValue placeholder="选择角色" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="user">用户</SelectItem>
                                            <SelectItem value="admin">管理员</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="password">密码</Label>
                            <Input id="password" type="password" {...form.register('password')} placeholder={editingUser ? "留空则不修改" : "必需"} />
                             {form.formState.errors.password && <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>}
                        </div>
                         <DialogFooter>
                            <DialogClose asChild>
                                <Button type="button" variant="secondary">取消</Button>
                            </DialogClose>
                            <Button type="submit" disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                保存
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

    
