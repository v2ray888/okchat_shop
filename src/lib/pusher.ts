import Pusher from 'pusher';
import { db } from '@/lib/db';
import { systemSettings } from '@/lib/schema';
import { inArray } from 'drizzle-orm';

let pusherInstance: Pusher | null = null;

async function fetchPusherSettings() {
    try {
        const settings = await db.query.systemSettings.findMany({
            where: inArray(systemSettings.key, ['PUSHER_APP_ID', 'PUSHER_SECRET']),
        });

        const settingsMap = settings.reduce((acc, setting) => {
            acc[setting.key] = setting.value;
            return acc;
        }, {} as Record<string, any>);
        
        return {
            appId: settingsMap['PUSHER_APP_ID'] || process.env.PUSHER_APP_ID,
            secret: settingsMap['PUSHER_SECRET'] || process.env.PUSHER_SECRET,
            key: process.env.NEXT_PUBLIC_PUSHER_KEY,
            cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
        };

    } catch (error) {
        console.error("Failed to fetch pusher settings from DB, falling back to env vars:", error);
        return {
            appId: process.env.PUSHER_APP_ID,
            secret: process.env.PUSHER_SECRET,
            key: process.env.NEXT_PUBLIC_PUSHER_KEY,
            cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
        };
    }
}


export async function getLivePusherInstance(): Promise<Pusher> {
    const config = await fetchPusherSettings();
    
    if (!config.appId || !config.key || !config.secret || !config.cluster) {
        throw new Error('Pusher credentials are not fully configured. Check system settings and environment variables.');
    }

    // This creates a new instance on every call, ensuring config is fresh.
    // For a high-traffic app, you might cache this, but this is safer for dynamic configs.
    return new Pusher({
        appId: config.appId,
        key: config.key,
        secret: config.secret,
        cluster: config.cluster,
        useTLS: true,
    });
}
