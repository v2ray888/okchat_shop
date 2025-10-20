import { db } from '@/lib/db';
import { conversations, messages as messagesTable, users } from '@/lib/schema';
import { eq, asc, and, desc } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getLivePusherInstance } from '@/lib/pusher';

// GET a conversation's history
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const conversationId = searchParams.get('conversationId');

  if (!conversationId) {
    return NextResponse.json({ error: 'Conversation ID is required' }, { status: 400 });
  }

  try {
    const conversationMessages = await db.query.messages.findMany({
        where: eq(messagesTable.conversationId, conversationId),
        orderBy: [asc(messagesTable.timestamp)],
    });
    
    const conversation = await db.query.conversations.findFirst({
        where: eq(conversations.id, conversationId),
    });

    return NextResponse.json({ 
        id: conversation?.id, 
        name: conversation?.customerName,
        ipAddress: conversation?.ipAddress,
        isActive: conversation?.isActive,
        updatedAt: conversation?.updatedAt,
        messages: conversationMessages 
    });
  } catch (error: any) {
    console.error("Failed to fetch conversation history:", error);
    return NextResponse.json({ error: 'Failed to fetch conversation history', details: error.message }, { status: 500 });
  }
}

// POST a new message
export async function POST(req: NextRequest) {
  try {
    const { message, conversationId, role, senderName, appId, imageUrl } = await req.json();

    if ((!message || !message.trim()) && !imageUrl) {
      return NextResponse.json({ error: 'Missing message or image' }, { status: 400 });
    }
     if (!role) {
      return NextResponse.json({ error: 'Missing role' }, { status: 400 });
    }

    let currentConversationId = conversationId;
    
    const ip = req.ip ?? "127.0.0.1";

    // Create new conversation if it's a customer's first message
    if (role === 'customer' && !currentConversationId) {
        const newConversationResult = await db.insert(conversations).values({ 
            customerName: senderName || `访客`,
            isActive: true,
            updatedAt: new Date(),
            ipAddress: ip,
        }).returning();
        currentConversationId = newConversationResult[0].id;
    } else if (currentConversationId) {
       // Update the conversation's updatedAt timestamp
        await db.update(conversations)
            .set({ updatedAt: new Date(), isActive: true })
            .where(eq(conversations.id, currentConversationId));
    }

    if (!currentConversationId) {
        return NextResponse.json({ error: 'Conversation could not be found or created.' }, { status: 400 });
    }

    // Insert the new message
    const messagePayload: any = {
        conversationId: currentConversationId,
        sender: role,
        text: message || null,
        metadata: imageUrl ? { imageUrl } : undefined,
    };
    
    const insertedMessages = await db.insert(messagesTable).values(messagePayload).returning();
    
    // --- Trigger Pusher events ---
    const pusher = await getLivePusherInstance();
    const customerChannelName = `private-conversation-${currentConversationId}`;
    
    // Fetch the complete, updated conversation to send to the agent/customer
    const updatedConversation = await db.query.conversations.findFirst({
        where: eq(conversations.id, currentConversationId),
        with: {
            messages: {
                orderBy: asc(messagesTable.timestamp)
            }
        }
    });

    if (updatedConversation) {
        // Customer sent a message, notify all agents with a full conversation update
        const allAdmins = await db.query.users.findMany({ where: eq(users.role, 'admin') });
        for (const admin of allAdmins) {
            const agentChannel = `private-agent-${admin.id}`;
            // Use a unified event for simplicity on the client
            await pusher.trigger(agentChannel, 'conversation-update', updatedConversation);
        }

        // Also push the latest message to the customer channel (if they are on another device)
        if (role === 'agent') {
            await pusher.trigger(customerChannelName, 'new-message', insertedMessages[0]);
        }
    }

    return NextResponse.json({ success: true, newConversationId: currentConversationId }, { status: 200 });

  } catch (error: any) {
    console.error('Error in POST /api/stream-chat:', error);
    return NextResponse.json({ 
        error: 'Internal Server Error',
        details: error.message 
    }, { status: 500 });
  }
}


export async function DELETE(req: NextRequest) {
    const session = await getSession();
    const { searchParams } = new URL(req.url);
    const conversationId = searchParams.get('id');

    if (!session?.userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!conversationId) {
        return NextResponse.json({ error: 'Conversation ID is required' }, { status: 400 });
    }

    try {
        const updated = await db.update(conversations)
            .set({ isActive: false })
            .where(eq(conversations.id, conversationId))
            .returning();

        if (updated.length === 0) {
            return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
        }
        
        const pusher = await getLivePusherInstance();
        const agentChannel = `private-agent-${session.userId}`;
        await pusher.trigger(agentChannel, 'conversation-archived', { conversationId });

        return NextResponse.json({ success: true, conversationId });
    } catch (error: any) {
        console.error("Failed to archive conversation:", error);
        return NextResponse.json({ error: 'Failed to archive conversation', details: error.message }, { status: 500 });
    }
}
