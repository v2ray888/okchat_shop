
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
    // Subquery to correctly get only the last message for each conversation
    const lastMessageSubquery = db
      .selectDistinctOn([messagesTable.conversationId], {
        conversationId: messagesTable.conversationId,
        text: messagesTable.text,
        timestamp: messagesTable.timestamp,
        metadata: messagesTable.metadata,
      })
      .from(messagesTable)
      .orderBy(messagesTable.conversationId, desc(messagesTable.timestamp))
      .as('last_msg');

    const allConversations = await db
      .select({
        id: conversationsTable.id,
        customerName: conversationsTable.customerName,
        ipAddress: conversationsTable.ipAddress,
        isActive: conversationsTable.isActive,
        updatedAt: conversationsTable.updatedAt,
        lastMessageText: lastMessageSubquery.text,
        lastMessageTimestamp: lastMessageSubquery.timestamp,
        lastMessageMetadata: lastMessageSubquery.metadata
      })
      .from(conversationsTable)
      .leftJoin(lastMessageSubquery, eq(conversationsTable.id, lastMessageSubquery.conversationId))
      // We are fetching all conversations for the dashboard overview, not just active ones.
      // The frontend can filter if needed. But for a general overview, showing recent inactive ones might be useful.
      // Filtering on `isActive` is better done in the workbench.
      .orderBy(desc(conversationsTable.updatedAt));

    const result = allConversations.map(c => ({
        id: c.id,
        name: c.customerName,
        ipAddress: c.ipAddress,
        messages: c.lastMessageTimestamp ? [ // create a dummy message for preview
            {
                id: '', // Not needed for preview
                text: c.lastMessageText,
                sender: '', // Not needed for preview
                timestamp: c.lastMessageTimestamp,
                conversationId: c.id,
                metadata: c.lastMessageMetadata,
            }
        ] : [], 
        isActive: c.isActive,
        unread: 0, // Unread count logic is handled on the workbench via Pusher
        updatedAt: c.updatedAt,
    }));

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Failed to fetch conversations:', error);
    return NextResponse.json({ error: 'Failed to fetch conversations', details: error.message }, { status: 500 });
  }
}
