
import { db } from '@/lib/db';
import { conversations, messages as messagesTable, users } from '@/lib/schema';
import { eq, asc, and } from 'drizzle-orm';
import Pusher from 'pusher';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';

// Initialize Pusher
const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID!,
  key: process.env.NEXT_PUBLIC_PUSHER_KEY!,
  secret: process.env.PUSHER_SECRET!,
  cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER!,
  useTLS: true
});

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
    let isNewConversation = false;
    let conversationData: any;
    
    const ip = req.ip ?? "127.0.0.1";


    if (role === 'customer' && !currentConversationId) {
        isNewConversation = true;
        const newConversationResult = await db.insert(conversations).values({ 
            customerName: senderName || `访客`,
            isActive: true,
            updatedAt: new Date(),
            ipAddress: ip,
        }).returning();
        conversationData = newConversationResult[0];
        currentConversationId = conversationData.id;
    } else if (currentConversationId) {
        // Fetch latest conversation data for the payload
        conversationData = await db.query.conversations.findFirst({
            where: eq(conversations.id, currentConversationId),
        });
    }

    if (!currentConversationId || !conversationData) {
        return NextResponse.json({ error: 'Conversation could not be found or created.' }, { status: 400 });
    }

    // Update the conversation's updatedAt timestamp
    await db.update(conversations)
      .set({ updatedAt: new Date(), isActive: true })
      .where(eq(conversations.id, currentConversationId));
    
    // Update the local object for the payload
    conversationData.updatedAt = new Date();
    conversationData.isActive = true;


    const messagePayload: any = {
        conversationId: currentConversationId,
        sender: role,
    };

    if (imageUrl) {
        messagePayload.metadata = { imageUrl };
        messagePayload.text = message || null; 
    } else {
        messagePayload.text = message;
    }
    
    const insertedMessages = await db.insert(messagesTable).values(messagePayload).returning();
    const newMessage = insertedMessages[0];
    
    // This channel is for the specific customer's chat widget
    const customerChannelName = `private-conversation-${currentConversationId}`;
    
    // This is a general channel for all agents/admins
    // In a multi-agent app, you'd have a more complex logic to route this.
    const admin = await db.query.users.findFirst();
    if (!admin?.id) {
         console.error("No admin user found to send notifications to.");
         // Still return success for the client, but log the issue.
         return NextResponse.json({ success: true, newConversationId: currentConversationId }, { status: 200 });
    }
    const agentChannel = `private-agent-${admin.id}`;

    if (isNewConversation) {
        // A new conversation has started, notify the agent channel
        const payload = {
            ...conversationData,
            messages: [newMessage],
            unread: 1,
        };
        try {
            await pusher.trigger(agentChannel, 'new-conversation', payload);
        } catch (e) {
            console.error("Pusher trigger failed for new-conversation:", e);
        }
    }

    try {
        if (role === 'customer') {
            // Customer sent a message, notify agents
            const payload = { 
                conversation: conversationData,
                message: newMessage 
            };
            await pusher.trigger(agentChannel, 'new-message', payload);
        } else { // role === 'agent'
           // Agent sent a message, notify the customer
           await pusher.trigger(customerChannelName, 'new-message', newMessage);
        }
    } catch (e) {
        console.error("Pusher trigger failed for new-message:", e);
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
        
        const agentChannel = `private-agent-${session.userId}`;
        await pusher.trigger(agentChannel, 'conversation-archived', { conversationId });

        return NextResponse.json({ success: true, conversationId });
    } catch (error: any) {
        console.error("Failed to archive conversation:", error);
        return NextResponse.json({ error: 'Failed to archive conversation', details: error.message }, { status: 500 });
    }
}

    