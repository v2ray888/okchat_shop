"use client"

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { useSession } from "@/hooks/use-session";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

type SystemSetting = {
  key: string;
  value: any;
  description: string | null;
  type: string;
  group: string;
};

type GroupedSettings = Record<string, SystemSetting[]>;

// Dynamically create a form values type
type FormValues = Record<string, any>;

export default function SystemManagementPage() {
  const { session, isLoading: isSessionLoading } = useSession();
  const router = useRouter();
  const { toast } = useToast();
  const [settings, setSettings] = useState<GroupedSettings>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const { control, handleSubmit, reset } = useForm<FormValues>();

  useEffect(() => {
    if (!isSessionLoading && session?.role !== 'admin') {
      toast({ variant: 'destructive', title: '无权访问', description: '您没有权限访问此页面。' });
      router.push('/dashboard');
    }
  }, [session, isSessionLoading, router, toast]);

  useEffect(() => {
    if (session?.role === 'admin') {
      fetchSettings();
    }
  }, [session]);

  async function fetchSettings() {
    setIsLoading(true);
    try {
      const response = await fetch('/api/admin/system-settings');
      if (!response.ok) throw new Error('获取设置失败');
      const data: GroupedSettings = await response.json();
      setSettings(data);

      // Flatten settings to set form default values
      const defaultValues: FormValues = {};
      Object.values(data).forEach(group => {
        group.forEach(setting => {
          defaultValues[setting.key] = setting.value;
        });
      });
      reset(defaultValues);

    } catch (error) {
      toast({ variant: 'destructive', title: '错误', description: '无法加载系统设置。' });
    } finally {
      setIsLoading(false);
    }
  }

  async function onSubmit(data: FormValues) {
    setIsSaving(true);
    
    // Transform form data back into an array of settings
    const settingsToUpdate = Object.keys(data).map(key => ({
      key,
      value: data[key]
    }));

    try {
        const response = await fetch('/api/admin/system-settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settingsToUpdate),
        });

        if (!response.ok) throw new Error('保存失败');
        
        toast({ title: '成功', description: '系统设置已更新。' });
        fetchSettings(); // Refetch to confirm changes
    } catch (error) {
        toast({ variant: 'destructive', title: '错误', description: '无法保存系统设置。' });
    } finally {
        setIsSaving(false);
    }
  }

  const renderField = (setting: SystemSetting) => {
    switch (setting.type) {
      case 'boolean':
        return (
          <Controller
            name={setting.key}
            control={control}
            render={({ field }) => (
              <div className="flex items-center justify-between p-4 border rounded-lg">
                <div>
                  <Label htmlFor={setting.key} className="font-medium">{setting.description}</Label>
                </div>
                <Switch
                  id={setting.key}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </div>
            )}
          />
        );
      case 'string':
      default:
        return (
          <Controller
            name={setting.key}
            control={control}
            render={({ field }) => (
              <div className="space-y-2">
                <Label htmlFor={setting.key}>{setting.description}</Label>
                <Input id={setting.key} {...field} />
              </div>
            )}
          />
        );
    }
  };

  const PageSkeleton = () => (
     <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-96" />
        <Card>
            <CardHeader><Skeleton className="h-6 w-32" /></CardHeader>
            <CardContent className="space-y-4">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
        </Card>
    </div>
  );

  if (isLoading || isSessionLoading) {
    return <PageSkeleton />;
  }

  if (session?.role !== 'admin') {
    return null; // or a loading/redirecting state
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
            <h1 className="text-3xl font-bold font-headline">系统管理</h1>
            <p className="text-muted-foreground">管理核心系统参数和功能开关。</p>
        </div>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          保存更改
        </Button>
      </div>

      {Object.keys(settings).length > 0 ? (
        Object.entries(settings).map(([groupName, groupSettings]) => (
          <Card key={groupName}>
            <CardHeader>
              <CardTitle>{groupName}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {groupSettings.map(setting => (
                <div key={setting.key}>
                    {renderField(setting)}
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      ) : (
        <Card>
            <CardContent className="p-10 text-center text-muted-foreground">
                没有可用的系统设置。
            </CardContent>
        </Card>
      )}
    </form>
  );
}
