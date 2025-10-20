import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { db } from '@/lib/db';
import { systemSettings } from '@/lib/schema';
import { eq, sql, inArray } from 'drizzle-orm';

// Define the shape of a single setting for validation
type SystemSetting = {
  key: string;
  value: any;
};

// Seed initial settings if they don't exist
async function seedInitialSettings() {
  const initialSettings: (typeof systemSettings.$inferInsert)[] = [
    { key: 'ALLOW_NEW_REGISTRATIONS', value: true, description: '允许新用户注册', type: 'boolean', group: 'Authentication' },
    { key: 'ENABLE_GOOGLE_OAUTH', value: false, description: '启用 Google OAuth 登录', type: 'boolean', group: 'Authentication' },
    { key: 'MAINTENANCE_MODE', value: false, description: '启用全站维护模式', type: 'boolean', group: 'General' },
    { key: 'PUSHER_APP_ID', value: '', description: 'Pusher App ID', type: 'string', group: 'Integrations' },
    { key: 'PUSHER_SECRET', value: '', description: 'Pusher Secret', type: 'string', group: 'Integrations' },
  ];

  for (const setting of initialSettings) {
    try {
      // Insert only if the key does not exist
      await db.insert(systemSettings)
        .values(setting)
        .onConflictDoNothing();
    } catch (error) {
      console.warn(`Could not seed setting ${setting.key}:`, error);
    }
  }
}

// GET all system settings (admin only)
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (session?.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    // Seed settings to ensure they exist on first load
    await seedInitialSettings();

    const allSettings = await db.query.systemSettings.findMany({
      orderBy: (systemSettings, { asc }) => [asc(systemSettings.group), asc(systemSettings.key)],
    });

    // Group settings by their 'group' property for better UI presentation
    const groupedSettings = allSettings.reduce((acc, setting) => {
      const group = setting.group || 'General';
      if (!acc[group]) {
        acc[group] = [];
      }
      acc[group].push(setting);
      return acc;
    }, {} as Record<string, typeof allSettings>);

    return NextResponse.json(groupedSettings);
  } catch (error) {
    console.error('Failed to fetch system settings:', error);
    return NextResponse.json({ error: '获取系统设置失败' }, { status: 500 });
  }
}

// POST (update) system settings (admin only)
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (session?.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const settingsToUpdate: SystemSetting[] = await req.json();

    if (!Array.isArray(settingsToUpdate)) {
      return NextResponse.json({ error: 'Invalid data format' }, { status: 400 });
    }

    // Ensure all settings exist before attempting to update them
    await seedInitialSettings();
    
    const existingKeys = (await db.select({ key: systemSettings.key }).from(systemSettings)).map(r => r.key);
    const keysToUpdate = settingsToUpdate.map(s => s.key);
    
    // Check for any keys that might not be in the DB even after seeding (highly unlikely but safe)
    const missingKeys = keysToUpdate.filter(k => !existingKeys.includes(k));
    if (missingKeys.length > 0) {
      // This case should ideally not be hit if seeding is correct.
      // But as a safeguard, we could attempt to insert them.
      // For now, we'll just log it.
       console.warn("Attempting to update keys that do not exist in the database:", missingKeys);
    }


    // Use a transaction to update all settings at once
    await db.transaction(async (tx) => {
      for (const setting of settingsToUpdate) {
        if (setting.key && setting.value !== undefined) {
           await tx
            .update(systemSettings)
            .set({ 
              value: sql`CAST(${JSON.stringify(setting.value)} AS jsonb)`
            })
            .where(eq(systemSettings.key, setting.key));
        }
      }
    });

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Failed to update system settings:', error);
    return NextResponse.json({ error: '更新系统设置失败' }, { status: 500 });
  }
}
