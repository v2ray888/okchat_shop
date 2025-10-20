
import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { conversations as conversationsTable, messages as messagesTable } from '@/lib/schema';
import { desc, eq, and, sql } from 'drizzle-orm';

export async function GET(req: NextRequest) {
  const session = await getSession();

  if (!session?.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Subquery to get the last message for each conversation
    const lastMessageSubquery = db
        .select({
            conversationId: messagesTable.conversationId,
            text: messagesTable.text,
            timestamp: sql<string>`MAX(${messagesTable.timestamp})`.as('last_timestamp'),
            metadata: messagesTable.metadata,
        })
        .from(messagesTable)
        .groupBy(messagesTable.conversationId, messagesTable.text, messagesTable.timestamp, messagesTable.metadata)
        .as('last_msg');

    const allConversations = await db
      .select({
        id: conversationsTable.id,
        customerName: conversationsTable.customerName,
        ipAddress: conversationsTable.ipAddress,
        isActive: conversationsTable.isActive,
        updatedAt: conversationsTable.updatedAt,
        lastMessage: {
            text: lastMessageSubquery.text,
            timestamp: lastMessageSubquery.timestamp,
            metadata: lastMessageSubquery.metadata
        }
      })
      .from(conversationsTable)
      .leftJoin(lastMessageSubquery, eq(conversationsTable.id, lastMessageSubquery.conversationId))
      .where(eq(conversationsTable.isActive, true))
      .orderBy(desc(conversationsTable.updatedAt));

    const result = allConversations.map(c => ({
        id: c.id,
        name: c.customerName,
        ipAddress: c.ipAddress,
        messages: c.lastMessage && c.lastMessage.timestamp ? [
            {
                id: '', // Not needed for preview
                text: c.lastMessage.text,
                sender: '', // Not needed for preview
                timestamp: c.lastMessage.timestamp,
                conversationId: c.id,
                metadata: c.lastMessage.metadata,
            }
        ] : [], 
        isActive: c.isActive,
        unread: 0, 
        updatedAt: c.updatedAt,
    }));

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Failed to fetch conversations:', error);
    return NextResponse.json({ error: 'Failed to fetch conversations', details: error.message }, { status: 500 });
  }
}

    